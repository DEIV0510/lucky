// Consola de administración (se corre EN EL SERVIDOR, nunca desde la web):
//   npm run admin:crear   → crea el primer administrador (solo si no hay ninguno)
//   npm run admin:clave   → cambia la contraseña de un administrador (si se olvidó)
//   npm run admin:hash    → genera ADMIN_CLAVE_HASH para crear el administrador desde variables de entorno
// La contraseña se escribe oculta y nunca se guarda en texto plano (solo su hash scrypt).
import path from 'node:path';
import fs from 'node:fs';
import readline from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { preparar } from '../src/server/esquema.mjs';
import { cifrarClave, claveDebil, usuarioValido } from '../src/server/clave.mjs';

try {
  process.loadEnvFile('.env');
} catch {}
const DATA_DIR = path.resolve(process.env.DATA_DIR || 'datos');
const RUTA_BASE = path.join(DATA_DIR, 'lucky.db');
const orden = process.argv[2];

// ─── preguntas (la contraseña no se muestra al escribir) ───
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let oculto = false;
const escribir = rl._writeToOutput?.bind(rl);
if (escribir) rl._writeToOutput = (s) => (oculto && !s.startsWith('\r\n') && !s.startsWith('\n') ? undefined : escribir(s));
const lineas = [];
let esperando = null;
rl.on('line', (l) => (esperando ? (esperando(l), (esperando = null)) : lineas.push(l)));
rl.on('close', () => esperando?.(null));
function pregunta(texto, ocultar = false) {
  process.stdout.write(texto);
  oculto = ocultar && process.stdin.isTTY;
  return new Promise((ok) => {
    const fin = (l) => {
      if (oculto) process.stdout.write('\n');
      oculto = false;
      if (l === null) {
        console.error('\nCancelado.');
        process.exit(1);
      }
      ok(l);
    };
    if (lineas.length) fin(lineas.shift());
    else esperando = fin;
  });
}

async function pideClave(usuario) {
  for (let i = 0; i < 3; i++) {
    const c = await pregunta('Contraseña nueva (mínimo 12 caracteres): ', true);
    const motivo = claveDebil(c, usuario);
    if (motivo) {
      console.log(`  ✗ ${motivo}`);
      continue;
    }
    const r = await pregunta('Repítela: ', true);
    if (r !== c) {
      console.log('  ✗ No coinciden.');
      continue;
    }
    return c;
  }
  console.error('Demasiados intentos. No se cambió nada.');
  process.exit(1);
}

function abrir() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(RUTA_BASE);
  preparar(db);
  return db;
}
const ahora = () => new Date().toISOString();
const audita = (db, adminId, usuario, accion, resumen) =>
  db.prepare('INSERT INTO auditoria (fecha, admin_id, usuario, ip, accion, entidad, entidad_id, resumen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(ahora(), adminId, usuario, 'consola', accion, 'admin', String(adminId ?? ''), resumen);

async function crear() {
  const db = abrir();
  const hay = db.prepare('SELECT COUNT(*) AS n FROM admins').get().n;
  if (hay) {
    console.error('Ya existe un administrador. Para cambiar su contraseña usa: npm run admin:clave');
    process.exit(1);
  }
  console.log('Crear el administrador del panel de LUCKY STORE\n');
  let usuario = '';
  for (let i = 0; i < 3 && !usuario; i++) {
    const u = (await pregunta('Usuario (letras, números, punto o guion; 3 a 40): ')).trim();
    if (usuarioValido(u)) usuario = u;
    else console.log('  ✗ Usuario no válido.');
  }
  if (!usuario) process.exit(1);
  const clave = await pideClave(usuario);
  const hash = await cifrarClave(clave);
  const t = ahora();
  const r = db.prepare('INSERT INTO admins (usuario, hash, creado, clave_cambiada) VALUES (?, ?, ?, ?)').run(usuario, hash, t, t);
  audita(db, Number(r.lastInsertRowid), usuario, 'crear-admin', `Se creó el administrador «${usuario}» desde la consola`);
  db.close();
  console.log(`\n✓ Administrador «${usuario}» creado. Entra en /admin/ con ese usuario y contraseña.`);
}

async function clave() {
  const db = abrir();
  const admins = db.prepare('SELECT id, usuario FROM admins ORDER BY id').all();
  if (!admins.length) {
    console.error('No hay administradores. Créalo con: npm run admin:crear');
    process.exit(1);
  }
  console.log('Administradores: ' + admins.map((a) => a.usuario).join(', '));
  const u = (await pregunta('Usuario al que se le cambia la contraseña: ')).trim();
  const a = admins.find((x) => x.usuario.toLowerCase() === u.toLowerCase());
  if (!a) {
    console.error('Ese usuario no existe.');
    process.exit(1);
  }
  const c = await pideClave(a.usuario);
  const hash = await cifrarClave(c);
  db.exec('BEGIN IMMEDIATE');
  db.prepare('UPDATE admins SET hash = ?, clave_cambiada = ?, activo = 1 WHERE id = ?').run(hash, ahora(), a.id);
  // se cierran todas sus sesiones abiertas y se limpian los bloqueos por intentos fallidos
  db.prepare('DELETE FROM sesiones WHERE admin_id = ?').run(a.id);
  db.prepare('DELETE FROM intentos WHERE usuario = ? AND ok = 0').run(a.usuario.toLowerCase());
  audita(db, a.id, a.usuario, 'cambiar-clave', 'Cambió la contraseña desde la consola y cerró todas las sesiones');
  db.exec('COMMIT');
  db.close();
  console.log(`\n✓ Contraseña de «${a.usuario}» cambiada. Se cerraron sus sesiones abiertas.`);
}

async function hash() {
  console.log('Genera el valor de ADMIN_CLAVE_HASH (no se guarda nada).\n');
  const c = await pideClave('');
  console.log('\nADMIN_CLAVE_HASH=' + (await cifrarClave(c)));
  console.log('\nPonlo como variable de entorno del servidor junto con ADMIN_USUARIO. Al arrancar, si no hay');
  console.log('ningún administrador, se crea con esos datos. Después puedes quitar la variable.');
}

const ordenes = { crear, clave, hash };
if (!ordenes[orden]) {
  console.log('Uso: node scripts/admin.mjs crear | clave | hash');
  process.exit(1);
}
await ordenes[orden]();
rl.close();
