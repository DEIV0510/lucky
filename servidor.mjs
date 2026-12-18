// Servidor de producción: `npm run build` y luego `npm start` (node servidor.mjs).
// Envuelve el servidor de Astro para:
//  · usar la IP real del visitante solo si hay un proxy de confianza (TRUST_PROXY=1);
//    sin eso se ignoran las cabeceras X-Forwarded-* (cualquiera podría inventarlas);
//  · poner cabeceras de seguridad y caché también a los archivos estáticos (fotos, fuentes, video).
import http from 'node:http';
import { randomBytes } from 'node:crypto';

// variables de un archivo .env junto al código, si existe (las del sistema mandan)
try {
  process.loadEnvFile('.env');
} catch {}
process.env.ASTRO_NODE_AUTOSTART = 'disabled';
// firma secreta de este proceso: el sitio solo cree los encabezados x-lucky-* si la traen
const FIRMA = randomBytes(24).toString('hex');
globalThis.__luckyFirma = FIRMA;
const { handler } = await import('./dist/server/entry.mjs');

const PUERTO = Number(process.env.PORT) || 4321;
const HOST = process.env.HOST || '0.0.0.0';
const CONFIAR = process.env.TRUST_PROXY === '1';
const HTTPS = (process.env.SITE_URL || '').startsWith('https://');

const servidor = http.createServer((req, res) => {
  let ip = req.socket.remoteAddress || '';
  let host = String(req.headers.host || '');
  if (CONFIAR) {
    const fh = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    if (fh) host = fh;
    // el último salto lo agrega el proxy de confianza
    const xff = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (xff.length) ip = xff.at(-1);
  } else {
    for (const h of ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'forwarded', 'x-real-ip']) delete req.headers[h];
  }
  req.headers['x-lucky-ip'] = ip.replace(/^::ffff:/, '').slice(0, 64);
  req.headers['x-lucky-host'] = host.slice(0, 255);
  req.headers['x-lucky-firma'] = FIRMA;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  if (HTTPS) res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  const ruta = (req.url || '/').split('?')[0];
  if (/^\/(img|catalogo|video|marca)\//.test(ruta)) {
    res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  } else if (/^\/(fonts|media)\//.test(ruta)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  }
  handler(req, res);
});

servidor.requestTimeout = 10 * 60 * 1000; // subir una copia grande puede tardar
servidor.headersTimeout = 30 * 1000;
servidor.keepAliveTimeout = 5 * 1000;
servidor.on('clientError', (_e, socket) => socket.destroy());
servidor.listen(PUERTO, HOST, () => console.log(`[lucky] Tienda en http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PUERTO}`));

const cerrar = () => servidor.close(() => process.exit(0));
process.on('SIGTERM', cerrar);
process.on('SIGINT', cerrar);
