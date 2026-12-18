// Pasa una base SQLite del panel (versión con servidor propio, rama `admin`) al formato de Vercel:
//   contenido/sitio.json  → lo publicado (la tienda se arma con esto)
//   <salida>/borrador.json → el borrador del panel (va en la rama `datos` del repositorio)
//   <salida>/fotos/        → fotos subidas desde el panel (si la base tenía)
// Uso: node scripts/exportar-base.mjs <ruta/lucky.db> <carpeta-salida> [carpeta-de-fotos]
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const [rutaBase, salida, fotosOrigen] = process.argv.slice(2);
if (!rutaBase || !salida) {
  console.log('Uso: node scripts/exportar-base.mjs <ruta/lucky.db> <carpeta-salida> [carpeta-de-fotos]');
  process.exit(1);
}
const db = new DatabaseSync(rutaBase, { readOnly: true });
const pub = db.prepare('SELECT id, fecha, cambios, datos FROM publicaciones ORDER BY id DESC LIMIT 1').get();
if (!pub) throw new Error('La base no tiene ninguna publicación.');

// lo publicado (una clave por línea: los cambios se leen bien en el historial de Git)
fs.mkdirSync('contenido', { recursive: true });
fs.writeFileSync('contenido/sitio.json', JSON.stringify(JSON.parse(pub.datos), null, 1) + '\n');

// el borrador: mismo formato que volcarBase() de src/server/db.ts
const TABLAS = ['meta', 'ajustes', 'fotos', 'categorias', 'productos', 'producto_categorias', 'tallas', 'variantes', 'variante_fotos', 'existencias', 'banners', 'menu', 'paginas', 'auditoria'];
const cambios = db.prepare("SELECT valor FROM meta WHERE clave = 'cambios'").get()?.valor ?? '0';
const partes = [];
for (const t of TABLAS) {
  let filas = t === 'meta' ? [] : db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all();
  if (t === 'meta')
    filas = [
      { clave: 'cambios', valor: String(cambios) },
      { clave: 'pub_n', valor: String(pub.id) },
      { clave: 'pub_fecha', valor: pub.fecha },
      { clave: 'pub_cambios', valor: String(pub.cambios) },
    ];
  if (t === 'auditoria') filas = filas.slice(-400).map(({ usuario, ip, detalle, ...f }) => f);
  partes.push(`${JSON.stringify(t)}: [${filas.length ? '\n' + filas.map((f) => JSON.stringify(f)).join(',\n') + '\n' : ''}]`);
}
fs.mkdirSync(salida, { recursive: true });
fs.writeFileSync(path.join(salida, 'borrador.json'), `{"formato": 1, "tablas": {\n${partes.join(',\n')}\n}}\n`);
if (fotosOrigen && fs.existsSync(fotosOrigen)) {
  fs.mkdirSync(path.join(salida, 'fotos'), { recursive: true });
  for (const n of fs.readdirSync(fotosOrigen)) fs.copyFileSync(path.join(fotosOrigen, n), path.join(salida, 'fotos', n));
}
console.log(`Listo: contenido/sitio.json y ${path.join(salida, 'borrador.json')} (publicación #${pub.id}).`);
