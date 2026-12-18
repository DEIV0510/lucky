// Acceso al panel: inicio de sesión, sesión firmada, límite de intentos y cambio de contraseña.
//
// La sesión va en una cookie HttpOnly firmada con HMAC-SHA256 (clave SESION_SECRETO del servidor):
// usuario, inicio, último uso y vencimiento. Sin la clave no se puede inventar ni alargar.
// Vence a las N horas (Configuración) o tras 2 horas sin usar el panel. «Cerrar las demás sesiones»
// y el cambio de contraseña invalidan todas las sesiones anteriores (meta.sesiones_desde).
import { randomBytes, createHash, createHmac, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { meta, ponMeta, tx, ahora } from './db';
import { verificarClave, cifrarClave, claveDebil, HASH_FALSO } from './clave.mjs';
import { ajuste } from './ajustes';
import { registrar } from './auditoria';
import { HTTPS, SECRETO, ADMIN } from './entorno';

export const COOKIE_SESION = HTTPS ? '__Host-lucky_s' : 'lucky_s';
export const COOKIE_PREVIA = HTTPS ? '__Host-lucky_pre' : 'lucky_pre';
export const opcionesCookie = (maxAge?: number) => ({
  httpOnly: true,
  secure: HTTPS,
  sameSite: 'strict' as const,
  path: '/',
  ...(maxAge !== undefined ? { maxAge } : {}),
});

const INACTIVIDAD_MS = 2 * 60 * 60 * 1000; // 2 horas sin usar el panel
export const token = (n = 32) => randomBytes(n).toString('base64url');

const iguales = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
/** Clave derivada para cada uso (sesión, formularios, contraseña guardada). */
const clave = (uso: string) => createHmac('sha256', SECRETO).update(`lucky-panel|${uso}`).digest();
const firma = (uso: string, datos: string) => createHmac('sha256', clave(uso)).update(datos).digest('base64url');
export const secretoListo = () => SECRETO.length >= 32;

// ─── cookie de sesión ───
interface Carga {
  u: string; // usuario
  n: string; // id de la sesión
  i: number; // inicio (ms)
  v: number; // último uso (ms)
  e: number; // vence (ms)
}
function sellar(c: Carga) {
  const p = Buffer.from(JSON.stringify(c)).toString('base64url');
  return `${p}.${firma('sesion', p)}`;
}
function abrir(t: string | undefined): Carga | null {
  if (!t || t.length > 600 || !secretoListo()) return null;
  const partes = t.split('.');
  if (partes.length !== 2 || !iguales(partes[1], firma('sesion', partes[0]))) return null;
  try {
    const c = JSON.parse(Buffer.from(partes[0], 'base64url').toString('utf8')) as Carga;
    if (typeof c.u !== 'string' || typeof c.n !== 'string' || ![c.i, c.v, c.e].every(Number.isFinite)) return null;
    return c;
  } catch {
    return null;
  }
}
const mismoUsuario = (u: string) => !!ADMIN.usuario && u.toLowerCase() === ADMIN.usuario.toLowerCase();
const horasSesion = () => Math.min(24, Math.max(1, Number(ajuste('config').sesionHoras) || 8));

export interface SesionActiva {
  id: number;
  usuario: string;
  sesion: string;
  csrf: string;
  inicio: string;
  expira: string;
  /** Cookie renovada (último uso) para mandar en la respuesta. */
  renovada?: { valor: string; maxAge: number };
}

/** Sesión válida o null. Necesita el borrador cargado (para saber si se cerraron las sesiones). */
export function validar(t: string | undefined): SesionActiva | null {
  const c = abrir(t);
  if (!c || !mismoUsuario(c.u)) return null;
  const ya = Date.now();
  if (c.e < ya || c.v + INACTIVIDAD_MS < ya) return null;
  if (c.i < Number(meta('sesiones_desde') || 0)) return null;
  const s: SesionActiva = {
    id: 1,
    usuario: ADMIN.usuario,
    sesion: c.n,
    csrf: firma('csrf', c.n),
    inicio: new Date(c.i).toISOString(),
    expira: new Date(c.e).toISOString(),
  };
  // el último uso se anota como mucho una vez por minuto
  if (ya - c.v > 60000) s.renovada = { valor: sellar({ ...c, v: ya }), maxAge: Math.max(1, Math.floor((c.e - ya) / 1000)) };
  return s;
}

/** Solo la firma y los vencimientos (sin leer el borrador): para las fotos del panel. */
export function firmaValida(t: string | undefined) {
  const c = abrir(t);
  const ya = Date.now();
  return !!c && mismoUsuario(c.u) && c.e >= ya && c.v + INACTIVIDAD_MS >= ya;
}

/** Sesión nueva (al entrar o al cambiar la contraseña). */
function nueva(inicio = Date.now()) {
  const maxAge = horasSesion() * 3600;
  return { valor: sellar({ u: ADMIN.usuario, n: token(16), i: inicio, v: inicio, e: inicio + maxAge * 1000 }), maxAge };
}

// ─── contraseña: la de las variables de entorno, o la cambiada desde el panel (cifrada) ───
// La cambiada se guarda en el borrador CIFRADA con AES-256-GCM (el repositorio puede ser público) y
// atada a la contraseña del entorno: si se pone otra ADMIN_CLAVE_HASH en el servidor, vuelve a mandar esa.
const huellaEntorno = () => createHash('sha256').update(ADMIN.hash).digest('hex').slice(0, 24);
function cifrar(t: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave('clave-admin'), iv);
  const ct = Buffer.concat([c.update(t, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}
function descifrar(s: string): string | null {
  try {
    const [v, iv, tag, ct] = s.split('.');
    if (v !== 'v1') return null;
    const d = createDecipheriv('aes-256-gcm', clave('clave-admin'), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
function hashActual() {
  const g = meta('clave_admin');
  const d = g && secretoListo() ? descifrar(g) : null;
  if (d) {
    try {
      const o = JSON.parse(d) as { base?: string; hash?: string };
      if (o.base === huellaEntorno() && typeof o.hash === 'string') return o.hash;
    } catch {}
  }
  return ADMIN.hash;
}
export const claveCambiada = () => (meta('clave_admin') && hashActual() !== ADMIN.hash ? meta('clave_cambiada') || '' : '');

// ─── intentos fallidos (en la memoria de cada servidor) ───
const VENTANA_IP = 15 * 60 * 1000;
const MAX_IP = 5;
const VENTANA_USUARIO = 60 * 60 * 1000;
const MAX_USUARIO = 10;
const G = globalThis as unknown as { __luckyFallos?: Map<string, number[]> };
const fallos: Map<string, number[]> = (G.__luckyFallos ??= new Map());
function recientes(k: string, ventana: number) {
  const t = Date.now();
  const l = (fallos.get(k) ?? []).filter((x) => t - x < ventana);
  if (l.length) fallos.set(k, l);
  else fallos.delete(k);
  return l;
}
function anotarFallo(...claves: string[]) {
  if (fallos.size > 5000) fallos.clear();
  for (const k of claves) fallos.set(k, [...(fallos.get(k) ?? []), Date.now()]);
}
/** Minutos que faltan para poder intentar de nuevo (0 = puede intentar). */
export function bloqueo(ip: string, usuario: string) {
  const t = Date.now();
  const porIp = recientes(`ip:${ip}`, VENTANA_IP);
  if (porIp.length >= MAX_IP) return Math.ceil((porIp[porIp.length - MAX_IP] + VENTANA_IP - t) / 60000);
  const porU = recientes(`u:${usuario.toLowerCase()}`, VENTANA_USUARIO);
  if (porU.length >= MAX_USUARIO) return Math.ceil((porU[porU.length - MAX_USUARIO] + VENTANA_USUARIO - t) / 60000);
  return 0;
}

// scrypt usa 32 MiB por cálculo: no más de 3 a la vez
let enCurso = 0;
const MAX_SIMULTANEOS = 3;

export type ResultadoEntrada = { ok: true; valor: string; maxAge: number } | { ok: false; error: string };

export async function entrar(usuario: string, claveTexto: string, ip: string): Promise<ResultadoEntrada> {
  const u = String(usuario).trim().slice(0, 40);
  const espera = bloqueo(ip, u);
  if (espera > 0) return { ok: false, error: `Demasiados intentos. Espera ${espera} ${espera === 1 ? 'minuto' : 'minutos'} y vuelve a intentar.` };
  if (enCurso >= MAX_SIMULTANEOS) return { ok: false, error: 'El servidor está ocupado. Intenta de nuevo en unos segundos.' };
  enCurso++;
  let valido = false;
  try {
    const existe = mismoUsuario(u);
    // mismo trabajo exista o no el usuario: no se puede saber cuál es por el tiempo de respuesta
    valido = (await verificarClave(String(claveTexto).slice(0, 200), existe ? hashActual() : HASH_FALSO)) && existe;
  } finally {
    enCurso--;
  }
  if (!valido) {
    anotarFallo(`ip:${ip}`, `u:${u.toLowerCase()}`);
    return { ok: false, error: 'Usuario o contraseña incorrectos.' };
  }
  fallos.delete(`u:${u.toLowerCase()}`);
  return { ok: true, ...nueva() };
}

/** Cierra las sesiones de los otros equipos. Devuelve la cookie nueva de esta sesión. */
export function cerrarOtras(adminId: number) {
  const t = Date.now();
  tx(() => {
    ponMeta('sesiones_desde', String(t));
    registrar(adminId, 'cerrar-sesiones', 'sesion', '', 'Cerró las sesiones abiertas en otros equipos');
  });
  return nueva(t);
}

/** Cambia la contraseña. Devuelve el error ('' si salió bien) y la cookie nueva de esta sesión. */
export async function cambiarClave(adminId: number, actual: string, nuevaClave: string, repetida: string) {
  if (!secretoListo()) return { error: 'El servidor no tiene SESION_SECRETO: no se puede cambiar la contraseña desde aquí.' };
  if (nuevaClave !== repetida) return { error: 'La contraseña nueva y su repetición no coinciden.' };
  const debil = claveDebil(nuevaClave, ADMIN.usuario);
  if (debil) return { error: debil };
  const hash0 = hashActual();
  if (!(await verificarClave(String(actual).slice(0, 200), hash0))) return { error: 'La contraseña actual no es correcta.' };
  if (await verificarClave(nuevaClave, hash0)) return { error: 'La contraseña nueva debe ser distinta de la actual.' };
  const hash = await cifrarClave(nuevaClave);
  const t = Date.now();
  tx(() => {
    ponMeta('clave_admin', cifrar(JSON.stringify({ base: huellaEntorno(), hash })));
    ponMeta('clave_cambiada', ahora());
    // las demás sesiones se cierran: si alguien tenía la clave vieja, queda afuera
    ponMeta('sesiones_desde', String(t));
    registrar(adminId, 'cambiar-clave', 'admin', String(adminId), 'Cambió la contraseña del panel y cerró las demás sesiones');
  });
  return { error: '', cookie: nueva(t) };
}

export { claveDebil, horasSesion };
