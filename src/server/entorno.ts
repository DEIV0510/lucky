// Configuración del servidor (variables de entorno). Nada de esto llega al navegador.
import path from 'node:path';

/** Carpeta de datos: base SQLite, fotos subidas y copias. NUNCA dentro de public/ ni dist/. */
export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'datos');
export const RUTAS = {
  base: path.join(DATA_DIR, 'lucky.db'),
  fotos: path.join(DATA_DIR, 'fotos'),
  papelera: path.join(DATA_DIR, 'papelera'),
  respaldos: path.join(DATA_DIR, 'respaldos'),
  temporal: path.join(DATA_DIR, 'tmp'),
};

/** Dirección pública (https://…). Se usa para el origen permitido de los formularios y las cookies seguras. */
export const SITE_URL = (process.env.SITE_URL || '').replace(/\/+$/, '');
export const HTTPS = SITE_URL.startsWith('https://') || process.env.COOKIE_SEGURA === '1';

export const ORIGENES = new Set(
  [SITE_URL, ...(process.env.ORIGENES_EXTRA || '').split(',')].map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
);

export const PRODUCCION = import.meta.env.PROD;
