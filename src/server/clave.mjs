// Contraseñas del panel: scrypt (node:crypto) con sal aleatoria. Nunca se guarda la clave.
// Formato guardado: scrypt$N$r$p$sal(base64)$derivada(base64)
// Lo usan el servidor y la consola de administración (scripts/admin.mjs).
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

const N = 2 ** 15;
const R = 8;
const P = 1;
const LARGO = 64;
// N·r·128 = 32 MiB por cálculo; se deja margen
const MAXMEM = 96 * 1024 * 1024;

function derivar(clave, sal, n, r, p, largo) {
  return new Promise((ok, mal) => {
    scrypt(clave.normalize('NFKC'), sal, largo, { N: n, r, p, maxmem: MAXMEM }, (e, k) => (e ? mal(e) : ok(k)));
  });
}

export async function cifrarClave(clave) {
  const sal = randomBytes(16);
  const k = await derivar(clave, sal, N, R, P, LARGO);
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${k.toString('base64')}`;
}

/** Compara en tiempo constante. Una cadena mal formada nunca valida. */
export async function verificarClave(clave, guardada) {
  const partes = String(guardada).split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, n, r, p, salB, kB] = partes;
  const nn = Number(n), rr = Number(r), pp = Number(p);
  if (![nn, rr, pp].every(Number.isInteger) || nn < 2 ** 14 || nn > 2 ** 20 || rr < 1 || rr > 32 || pp < 1 || pp > 4) return false;
  const sal = Buffer.from(salB, 'base64');
  const esperada = Buffer.from(kB, 'base64');
  if (sal.length < 16 || esperada.length < 32) return false;
  const k = await derivar(clave, sal, nn, rr, pp, esperada.length);
  return k.length === esperada.length && timingSafeEqual(k, esperada);
}

/** Hash de relleno: se verifica contra él cuando el usuario no existe (mismo tiempo de respuesta). */
export const HASH_FALSO = 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

const COMUNES = new Set([
  '123456789012', 'contraseña123', 'contrasena123', 'password1234', 'luckystore123', 'lucky123456789',
  'qwertyuiopas', 'administrador', 'admin1234567', 'zarzal123456',
]);

/** Devuelve el motivo por el que la clave no sirve, o '' si sirve. */
export function claveDebil(clave, usuario = '') {
  const c = String(clave);
  if (c.length < 12) return 'La contraseña debe tener al menos 12 caracteres.';
  if (c.length > 200) return 'La contraseña es demasiado larga (máximo 200 caracteres).';
  if (/^(.)\1+$/.test(c)) return 'La contraseña no puede ser un solo carácter repetido.';
  const baja = c.toLowerCase();
  if (usuario && baja.includes(String(usuario).toLowerCase())) return 'La contraseña no puede contener el usuario.';
  if (COMUNES.has(baja)) return 'Esa contraseña es demasiado común.';
  const tipos = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(c)).length;
  if (tipos < 2 && c.length < 20) return 'Mezcla letras con números o símbolos (o usa una frase de 20 caracteres o más).';
  return '';
}

export const usuarioValido = (u) => /^[a-zA-Z0-9._-]{3,40}$/.test(String(u));
