// Después de compilar para Vercel: ajusta las rutas y cabeceras de .vercel/output/config.json.
//  · Todo /admin va SIEMPRE a la función normal (nunca a las páginas guardadas con ISR), también las
//    direcciones del panel que no existen: así nada del panel ni sus cookies puede quedar guardado.
//  · Archivos estáticos (fotos del sitio, fuentes, video, scripts): cabeceras de seguridad y caché.
// Las páginas (tienda y panel) ponen sus propias cabeceras desde src/middleware.ts, con la CSP calculada
// sobre el HTML de cada respuesta (huella sha256 de cada <script>/<style> en línea, sin 'unsafe-inline').
import fs from 'node:fs';
import path from 'node:path';

const CONFIG = path.join('.vercel/output', 'config.json');
if (!fs.existsSync(CONFIG)) {
  console.log('[cabeceras] no hay .vercel/output (compilación local): nada que hacer.');
  process.exit(0);
}

const seguridad = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const antes = [
  { src: '^/(?:_astro|img|video|marca|catalogo|fonts)/', headers: seguridad, continue: true },
  { src: '^/(?:img|video|marca|catalogo)/(.*)$', headers: { 'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400' }, continue: true },
  { src: '^/fonts/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
];
const despues = [{ src: '^/admin(?:/.*)?$', dest: '_render' }];

const config = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
const i = config.routes.findIndex((r) => r.handle === 'filesystem');
if (i < 0) throw new Error('[cabeceras] config.json sin "handle": "filesystem"');
if (!config.routes.some((r) => r.dest === '_render')) throw new Error('[cabeceras] config.json sin la función _render');
config.routes.splice(i + 1, 0, ...despues);
config.routes.splice(i, 0, ...antes);
fs.writeFileSync(CONFIG, JSON.stringify(config, null, '\t'));
const isr = config.routes.filter((r) => String(r.dest || '').startsWith('/_isr')).length;
console.log(`[cabeceras] /admin siempre a la función; ${isr} rutas de la tienda con ISR; cabeceras para archivos estáticos.`);
