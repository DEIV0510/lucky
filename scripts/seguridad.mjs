// Cabeceras de seguridad y caché → vercel.json (se corre solo después de `astro build`).
//
// CSP estricta: solo scripts y estilos propios. Los <script> y <style> en línea que deja
// la compilación se permiten por su huella sha256 (no hay 'unsafe-inline').
// Si se edita un script en línea, basta con volver a compilar: la huella se recalcula.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';
const paginas = [];
const camina = (d) => {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) camina(p);
    else if (p.endsWith('.html')) paginas.push(p);
  }
};
camina(DIST);

const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const scripts = new Set();
const estilos = new Set();
for (const p of paginas) {
  const html = fs.readFileSync(p, 'utf8');
  for (const [, attrs, codigo] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(attrs) || /type="application\/(ld\+)?json"/.test(attrs)) continue;
    scripts.add(sha(codigo));
  }
  for (const [, css] of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) estilos.add(sha(css));
  if (/\sstyle="/.test(html)) {
    console.error(`✗ ${p} tiene atributos style="…": la CSP los bloquearía. Pásalos a una clase.`);
    process.exitCode = 1;
  }
}

const csp = [
  "default-src 'self'",
  `script-src 'self' ${[...scripts].join(' ')}`,
  `style-src 'self' ${[...estilos].join(' ')}`,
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

const config = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  // Vercel lee este archivo ANTES de compilar: sin esto toma el preset «Other» y serviría public/
  framework: 'astro',
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  cleanUrls: true,
  trailingSlash: true,
  headers: [
    {
      source: '/(.*)',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
      ],
    },
    {
      // fotos, video y fuentes: solo para esta página (nadie las incrusta gastando el ancho de banda)
      source: '/(img|video|fonts|marca)/(.*)',
      headers: [{ key: 'Cross-Origin-Resource-Policy', value: 'same-origin' }],
    },
    { source: '/_astro/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/fonts/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/(img|video|marca)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] },
  ],
};

fs.writeFileSync('vercel.json', JSON.stringify(config, null, 2) + '\n');
console.log(`vercel.json · ${paginas.length} páginas · scripts en línea: ${scripts.size} · estilos en línea: ${estilos.size}`);
