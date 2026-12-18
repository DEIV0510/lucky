// Acceso al panel: inicio de sesión, sesiones en el servidor, límites de intentos y cambio de clave.
// El token de la cookie nunca se guarda: en la base queda solo su sha256.
import { randomBytes, createHash, createHmac } from 'node:crypto';
import { uno, todos, correr, tx, ahora, meta, ponMeta } from './db';
import { verificarClave, cifrarClave, claveDebil, HASH_FALSO, usuarioValido } from './clave.mjs';
import { ajuste } from './ajustes';
import { registrar } from './auditoria';
import { HTTPS } from './entorno';

export const COOKIE_SESION = HTTPS ? '__Host-lucky_s' : 'lucky_s';
export const COOKIE_PREVIA = HTTPS ? '__Host-lucky_pre' : 'lucky_pre';
export const COOKIE_VISTA = HTTPS ? '__Host-lucky_vista' : 'lucky_vista';
export const opcionesCookie = (maxAge?: number) => ({
  httpOnly: true,
  secure: HTTPS,
  sameSite: 'strict' as const,
  path: '/',
  ...(maxAge !== undefined ? { maxAge } : {}),
});

const INACTIVIDAD_MS = 2 * 60 * 60 * 1000; // 2 horas sin usar el panel
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const token = (n = 32) => randomBytes(n).toString('base64url');

/** Clave secreta del servidor para no guardar IPs en claro en los límites públicos. */
function sal() {
  let s = meta('sal_ip');
  if (!s) {
    s = token(32);
    ponMeta('sal_ip', s);
  }
  return s;
}
export const huellaIp = (ip: string) => createHmac('sha256', sal()).update(ip).digest('hex').slice(0, 32);

// ─── límite genérico por ventana de tiempo ───
/** Devuelve true si todavía está dentro del límite (y lo cuenta). */
export function limitar(clave: string, max: number, ventanaSeg: number) {
  const t = Date.now();
  return tx(() => {
    const f = uno('SELECT n, desde FROM limites WHERE clave = ?', clave);
    if (!f || t - Date.parse(f.desde) > ventanaSeg * 1000) {
      correr('INSERT INTO limites (clave, n, desde) VALUES (?, 1, ?) ON CONFLICT(clave) DO UPDATE SET n = 1, desde = excluded.desde', clave, new Date(t).toISOString());
      return true;
    }
    correr('UPDATE limites SET n = n + 1 WHERE clave = ?', clave);
    return f.n + 1 <= max;
  });
}

// ─── intentos de inicio de sesión ───
const VENTANA_IP = 15 * 60 * 1000;
const MAX_IP = 5;
const VENTANA_USUARIO = 60 * 60 * 1000;
const MAX_USUARIO = 10;

/** Minutos que faltan para poder intentar de nuevo (0 = puede intentar). */
export function bloqueo(ip: string, usuario: string) {
  const t = Date.now();
  const fallosIp = todos('SELECT fecha FROM intentos WHERE ip = ? AND ok = 0 AND fecha > ? ORDER BY fecha', ip, new Date(t - VENTANA_IP).toISOString());
  if (fallosIp.length >= MAX_IP) return Math.ceil((Date.parse(fallosIp[fallosIp.length - MAX_IP].fecha) + VENTANA_IP - t) / 60000);
  const fallosU = todos('SELECT fecha FROM intentos WHERE usuario = ? AND ok = 0 AND fecha > ? ORDER BY fecha', usuario.toLowerCase(), new Date(t - VENTANA_USUARIO).toISOString());
  if (fallosU.length >= MAX_USUARIO) return Math.ceil((Date.parse(fallosU[fallosU.length - MAX_USUARIO].fecha) + VENTANA_USUARIO - t) / 60000);
  return 0;
}

// scrypt usa 32 MiB por cálculo: no más de 3 a la vez
let enCurso = 0;
const MAX_SIMULTANEOS = 3;

export type ResultadoEntrada = { ok: true; token: string } | { ok: false; error: string };

export async function entrar(usuario: string, clave: string, ip: string, agente: string): Promise<ResultadoEntrada> {
  const u = String(usuario).trim().slice(0, 40);
  const espera = bloqueo(ip, u);
  if (espera > 0) return { ok: false, error: `Demasiados intentos. Espera ${espera} ${espera === 1 ? 'minuto' : 'minutos'} y vuelve a intentar.` };
  if (enCurso >= MAX_SIMULTANEOS) return { ok: false, error: 'El servidor está ocupado. Intenta de nuevo en unos segundos.' };
  enCurso++;
  let admin: Record<string, any> | undefined;
  let valido = false;
  try {
    admin = usuarioValido(u) ? uno('SELECT * FROM admins WHERE usuario = ? AND activo = 1', u) : undefined;
    // mismo trabajo exista o no el usuario: no se puede saber cuáles existen por el tiempo de respuesta
    valido = (await verificarClave(String(clave).slice(0, 200), admin?.hash ?? HASH_FALSO)) && !!admin;
  } finally {
    enCurso--;
  }
  correr('INSERT INTO intentos (ip, usuario, ok, fecha) VALUES (?, ?, ?, ?)', ip, u.toLowerCase(), valido ? 1 : 0, ahora());
  // los intentos viejos se borran (30 días)
  correr('DELETE FROM intentos WHERE fecha < ?', new Date(Date.now() - 30 * 864e5).toISOString());
  if (!valido || !admin) return { ok: false, error: 'Usuario o contraseña incorrectos.' };

  const t = token();
  const horas = Math.min(24, Math.max(1, ajuste('config').sesionHoras || 8));
  const ya = ahora();
  correr('DELETE FROM sesiones WHERE expira < ?', ya);
  correr(
    'INSERT INTO sesiones (id, admin_id, csrf, creada, vista, expira, ip, agente) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    sha(t),
    admin.id,
    token(),
    ya,
    ya,
    new Date(Date.now() + horas * 3600e3).toISOString(),
    ip,
    String(agente).slice(0, 200),
  );
  correr('UPDATE admins SET ultimo_acceso = ? WHERE id = ?', ya, admin.id);
  registrar(admin.id, 'entrar', 'sesion', '', 'Inició sesión', undefined, ip);
  return { ok: true, token: t };
}

export interface SesionActiva {
  id: number;
  usuario: string;
  sesion: string;
  csrf: string;
  expira: string;
}

export function validar(t: string | undefined): SesionActiva | null {
  if (!t || t.length > 100) return null;
  const id = sha(t);
  const f = uno(
    `SELECT s.id AS sid, s.csrf, s.vista, s.expira, a.id, a.usuario FROM sesiones s JOIN admins a ON a.id = s.admin_id
     WHERE s.id = ? AND a.activo = 1`,
    id,
  );
  if (!f) return null;
  const t0 = Date.now();
  if (Date.parse(f.expira) < t0 || Date.parse(f.vista) + INACTIVIDAD_MS < t0) {
    correr('DELETE FROM sesiones WHERE id = ?', id);
    return null;
  }
  // se anota el uso como mucho una vez por minuto
  if (t0 - Date.parse(f.vista) > 60000) correr('UPDATE sesiones SET vista = ? WHERE id = ?', new Date(t0).toISOString(), id);
  return { id: f.id, usuario: f.usuario, sesion: f.sid, csrf: f.csrf, expira: f.expira };
}

export function salir(t: string | undefined) {
  if (!t) return;
  const s = validar(t);
  correr('DELETE FROM sesiones WHERE id = ?', sha(t));
  if (s) registrar(s.id, 'salir', 'sesion', '', 'Cerró sesión');
}

export const sesionesDe = (adminId: number) => todos('SELECT id, creada, vista, expira, ip, agente FROM sesiones WHERE admin_id = ? AND expira > ? ORDER BY vista DESC', adminId, ahora());

export function cerrarSesion(adminId: number, sid: string) {
  const r = correr('DELETE FROM sesiones WHERE id = ? AND admin_id = ?', sid, adminId);
  if (r.cambios) registrar(adminId, 'cerrar-sesion', 'sesion', '', 'Cerró una sesión abierta');
  return r.cambios > 0;
}
export function cerrarOtras(adminId: number, actual: string) {
  const r = correr('DELETE FROM sesiones WHERE admin_id = ? AND id <> ?', adminId, actual);
  registrar(adminId, 'cerrar-sesiones', 'sesion', '', `Cerró ${r.cambios} sesiones abiertas en otros equipos`);
  return r.cambios;
}

export async function cambiarClave(adminId: number, sesionActual: string, actual: string, nueva: string, repetida: string) {
  const a = uno('SELECT * FROM admins WHERE id = ?', adminId);
  if (!a) return 'La cuenta no existe.';
  if (nueva !== repetida) return 'La contraseña nueva y su repetición no coinciden.';
  const debil = claveDebil(nueva, a.usuario);
  if (debil) return debil;
  if (!(await verificarClave(String(actual).slice(0, 200), a.hash))) {
    correr('INSERT INTO intentos (ip, usuario, ok, fecha) VALUES (?, ?, 0, ?)', 'panel', String(a.usuario).toLowerCase(), ahora());
    return 'La contraseña actual no es correcta.';
  }
  if (await verificarClave(nueva, a.hash)) return 'La contraseña nueva debe ser distinta de la actual.';
  const hash = await cifrarClave(nueva);
  tx(() => {
    correr('UPDATE admins SET hash = ?, clave_cambiada = ? WHERE id = ?', hash, ahora(), adminId);
    // las demás sesiones se cierran: si alguien tenía la clave vieja, queda afuera
    correr('DELETE FROM sesiones WHERE admin_id = ? AND id <> ?', adminId, sesionActual);
    registrar(adminId, 'cambiar-clave', 'admin', String(adminId), 'Cambió la contraseña del panel y cerró las demás sesiones');
  });
  return '';
}

/** Primer administrador desde variables de entorno (ADMIN_USUARIO + ADMIN_CLAVE_HASH), solo si no hay ninguno. */
export function adminDesdeEntorno() {
  const usuario = process.env.ADMIN_USUARIO?.trim();
  const hash = process.env.ADMIN_CLAVE_HASH?.trim();
  if (!usuario || !hash) return;
  if (uno('SELECT 1 FROM admins LIMIT 1')) return;
  if (!usuarioValido(usuario) || !hash.startsWith('scrypt$') || hash.split('$').length !== 6) {
    console.error('[lucky] ADMIN_USUARIO o ADMIN_CLAVE_HASH no tienen un formato válido; no se creó el administrador.');
    return;
  }
  const t = ahora();
  correr('INSERT INTO admins (usuario, hash, creado, clave_cambiada) VALUES (?, ?, ?, ?)', usuario, hash, t, t);
  registrar(null, 'crear-admin', 'admin', usuario, `Se creó el administrador «${usuario}» desde las variables de entorno`);
  console.log(`[lucky] Administrador «${usuario}» creado desde las variables de entorno. Ya puedes quitar ADMIN_CLAVE_HASH.`);
}

export { claveDebil };
