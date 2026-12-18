// Configuración del servidor (variables de entorno). Nada de esto llega al navegador.
import os from 'node:os';
import path from 'node:path';

/** Dirección pública (https://…). Se usa para el origen permitido de los formularios y las cookies seguras. */
export const SITE_URL = (process.env.SITE_URL || '').replace(/\/+$/, '');
export const EN_VERCEL = !!process.env.VERCEL;
export const HTTPS = EN_VERCEL || SITE_URL.startsWith('https://') || process.env.COOKIE_SEGURA === '1';

export const ORIGENES = new Set(
  [SITE_URL, ...(process.env.ORIGENES_EXTRA || '').split(',')].map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
);

export const PRODUCCION = import.meta.env.PROD;

// ─── dónde se guarda el borrador del panel ───
// «github»: rama `datos` del repositorio (así funciona en Vercel). «carpeta»: carpeta local (pruebas en el equipo).
export const GITHUB = {
  token: process.env.GITHUB_TOKEN?.trim() || '',
  repo: process.env.GITHUB_REPO?.trim() || 'DEIV0510/lucky',
  ramaDatos: process.env.GITHUB_RAMA_DATOS?.trim() || 'datos',
  ramaSitio: process.env.GITHUB_RAMA_SITIO?.trim() || 'main',
};
export const ALMACEN: 'github' | 'carpeta' = process.env.ALMACEN === 'carpeta' || (!GITHUB.token && !EN_VERCEL) ? 'carpeta' : 'github';

/** Carpeta local del borrador (solo modo «carpeta»). NUNCA dentro de public/ ni dist/. */
export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'datos');
/** Raíz donde «Publicar» escribe contenido/sitio.json y public/media (solo modo «carpeta»). */
export const SITIO_DIR = path.resolve(process.env.SITIO_DIR || '.');

/** Archivos de trabajo: fotos recién procesadas y copia local de las fotos del borrador. */
export const TEMPORAL = path.join(process.env.LUCKY_TMP || os.tmpdir(), 'lucky-panel');
export const RUTAS = {
  fotos: path.join(TEMPORAL, 'fotos'),
};

/** Clave secreta del servidor: firma las sesiones y cifra la contraseña cambiada desde el panel. */
export const SECRETO = process.env.SESION_SECRETO?.trim() || '';

/** Administrador del panel (variables de entorno; no hay registro público). */
export const ADMIN = {
  usuario: process.env.ADMIN_USUARIO?.trim() || '',
  hash: process.env.ADMIN_CLAVE_HASH?.trim() || '',
};

/** Qué falta para que el panel funcione (vacío = listo). Nunca muestra valores. */
export function faltaConfigurar() {
  const f: string[] = [];
  if (!ADMIN.usuario || !ADMIN.hash) f.push('ADMIN_USUARIO y ADMIN_CLAVE_HASH');
  if (SECRETO.length < 32) f.push('SESION_SECRETO (32 caracteres o más)');
  if (ALMACEN === 'github' && !GITHUB.token) f.push('GITHUB_TOKEN');
  return f;
}
