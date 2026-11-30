// Sirve dist/ como quedará publicado en Vercel, CON las cabeceras de vercel.json
// (así la CSP se prueba de verdad en local).
// Uso: npm run preview   (puerto 5721)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(raiz, 'dist');
const port = Number(process.argv[2] || process.env.PORT || 5721);
// se relee en cada petición: tras recompilar, la CSP nueva aplica sin reiniciar
const reglas = () =>
  JSON.parse(fs.readFileSync(path.join(raiz, 'vercel.json'), 'utf8')).headers.map((h) => ({ re: new RegExp(`^${h.source}$`), headers: h.headers }));
const tipos = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
};

http
  .createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const ruta = decodeURIComponent(url.pathname);
    let file = path.join(root, ruta);
    if (!file.startsWith(root)) return res.writeHead(403).end();
    const extra = {};
    for (const r of reglas()) if (r.re.test(ruta)) for (const h of r.headers) extra[h.key] = h.value;
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    let status = 200;
    if (!fs.existsSync(file)) {
      if (!ruta.endsWith('/') && fs.existsSync(path.join(root, ruta, 'index.html'))) {
        res.writeHead(308, { Location: `${ruta}/${url.search}` }).end();
        return;
      }
      file = path.join(root, '404.html');
      status = 404;
    }
    const ext = path.extname(file);
    const headers = { 'Content-Type': tipos[ext] || 'application/octet-stream', ...extra };
    delete headers['Strict-Transport-Security']; // en http://localhost no aplica
    const stat = fs.statSync(file);
    // rangos para el video (Safari los exige)
    if (ext === '.mp4' && req.headers.range) {
      const [a, b] = req.headers.range.replace('bytes=', '').split('-');
      const ini = Number(a), fin = b ? Number(b) : stat.size - 1;
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${ini}-${fin}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': fin - ini + 1 });
      fs.createReadStream(file, { start: ini, end: fin }).pipe(res);
      return;
    }
    const body = fs.readFileSync(file);
    if (/\.(html|js|css|json|xml|txt|svg|webmanifest)$/.test(ext) && /\bbr\b/.test(req.headers['accept-encoding'] || '')) {
      res.writeHead(status, { ...headers, 'Content-Encoding': 'br', Vary: 'Accept-Encoding' });
      res.end(zlib.brotliCompressSync(body));
    } else {
      res.writeHead(status, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Length': body.length });
      res.end(body);
    }
  })
  .listen(port, () => console.log(`LUCKY STORE (dist) → http://localhost:${port}/`));
