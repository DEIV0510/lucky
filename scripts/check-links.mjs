// QA: recorre dist/ y verifica que todo enlace, imagen, video y fuente interna exista.
// Uso: npm run build && node scripts/check-links.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = 'dist';
const files = [];
const walk = (d) => {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.html')) files.push(p);
  }
};
walk(root);

const refs = new Map();
const externos = new Set();
const ids = new Map();
const add = (u, from) => {
  if (!u) return;
  u = u.replaceAll('&amp;', '&');
  if (/^https?:/.test(u)) return externos.add(u.replace(/\?.*/, '?…'));
  if (/^(mailto:|tel:|data:|javascript:)/.test(u)) return;
  if (u.startsWith('#')) return;
  const clean = u.split('#')[0].split('?')[0];
  if (!clean) return;
  if (!refs.has(clean)) refs.set(clean, new Set());
  refs.get(clean).add(from);
};

for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  const from = f.split(path.sep).join('/');
  ids.set(from, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  for (const m of html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)) add(m[1], from);
  for (const m of html.matchAll(/\s(?:srcset|imagesrcset)="([^"]+)"/g)) for (const part of m[1].split(',')) add(part.trim().split(/\s+/)[0], from);
  for (const m of html.matchAll(/url\(([^)]+)\)/g)) add(m[1].replace(/['"]/g, ''), from);
}

const rotas = [];
for (const [u, from] of refs) {
  let p = path.join(root, decodeURIComponent(u));
  if (u.endsWith('/')) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) rotas.push(`${u}  ← ${[...from].slice(0, 2).join(', ')}`);
}
// anclas de la portada (/#coleccion…) y del propio documento (#contacto)
const portada = ids.get('dist/index.html') || new Set();
for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  const propio = ids.get(f.split(path.sep).join('/'));
  for (const [, ancla] of html.matchAll(/href="\/#([^"]+)"/g)) if (!portada.has(ancla)) rotas.push(`/#${ancla} (ancla inexistente) ← ${f}`);
  for (const [, ancla] of html.matchAll(/href="#([^"]+)"/g)) if (!propio.has(ancla)) rotas.push(`#${ancla} (ancla inexistente) ← ${f}`);
}

console.log(`páginas: ${files.length} · referencias internas: ${refs.size} · rotas: ${rotas.length}`);
for (const m of rotas) console.log('  ROTA', m);
console.log('externos:', [...externos].join('  '));
process.exit(rotas.length ? 1 : 0);
