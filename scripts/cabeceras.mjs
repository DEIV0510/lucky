// Después de compilar para Vercel: cabeceras de seguridad y caché para la tienda (páginas estáticas).
// CSP con la huella (sha256) de cada <script>/<style> en línea de todas las páginas: sin 'unsafe-inline'.
// El panel (/admin) pone sus propias cabeceras desde src/middleware.ts.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const SALIDA = '.vercel/output';
const CONFIG = path.join(SALIDA, 'config.json');
if (!fs.existsSync(CONFIG)) {
  console.log('[cabeceras] no hay .vercel/output (compilación local): nada que hacer.');
  process.exit(0);
}

const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const scripts = new Set();
const estilos = new Set();
let paginas = 0;
function recorrer(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = path.join(dir, e.name);
    if (e.isDirectory()) recorrer(r);
    else if (e.name.endsWith('.html')) {
      paginas++;
      const html = fs.readFileSync(r, 'utf8');
      for (const [, attrs, codigo] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
        if (/\bsrc=/.test(attrs) || /type="?application\/(ld\+)?json/.test(attrs)) continue;
        scripts.add(sha(codigo));
      }
      for (const [, css] of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) estilos.add(sha(css));
    }
  }
}
recorrer(path.join(SALIDA, 'static'));

const csp = [
  "default-src 'self'",
  `script-src 'self' ${[...scripts].join(' ')}`.trim(),
  `style-src 'self' ${[...estilos].join(' ')}`.trim(),
  "img-src 'self' data:",
  "media-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "frame-src 'none'",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

const rutas = [
  {
    src: '^/(?!admin(?:/|$)).*$',
    headers: {
      'Content-Security-Policy': csp,
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      'X-Permitted-Cross-Domain-Policies': 'none',
    },
    continue: true,
  },
  { src: '^/(?:img|video|marca|catalogo)/(.*)$', headers: { 'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400', 'Cross-Origin-Resource-Policy': 'same-origin' }, continue: true },
  { src: '^/fonts/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'same-origin' }, continue: true },
  // fotos subidas desde el panel: el nombre lleva versión, nunca cambian
  { src: '^/media/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'same-origin' }, continue: true },
];

const config = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
const i = config.routes.findIndex((r) => r.handle === 'filesystem');
if (i < 0) throw new Error('[cabeceras] config.json sin "handle": "filesystem"');
config.routes.splice(i, 0, ...rutas.map((r) => ({ ...r })));
fs.writeFileSync(CONFIG, JSON.stringify(config, null, '\t'));
console.log(`[cabeceras] ${paginas} páginas · ${scripts.size} scripts y ${estilos.size} estilos en línea con huella.`);
