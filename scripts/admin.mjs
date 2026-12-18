// Consola de administración (se corre en TU equipo, nunca desde la web):
//   npm run admin:vercel  → configura el panel en Vercel: usuario, contraseña (solo su hash scrypt),
//                           clave secreta de sesiones y el token de GitHub. Pide todo oculto.
//   npm run admin:hash    → solo genera ADMIN_CLAVE_HASH (por ejemplo, para otro servidor)
// La contraseña nunca se guarda ni se muestra: se escribe oculta y se convierte en hash aquí mismo.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';
import { cifrarClave, claveDebil, usuarioValido } from '../src/server/clave.mjs';

const orden = process.argv[2];

// ─── preguntas (lo oculto no se muestra al escribir) ───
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
    const c = await pregunta('Contraseña del panel (mínimo 12 caracteres): ', true);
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

async function hash() {
  console.log('Genera el valor de ADMIN_CLAVE_HASH (no se guarda nada).\n');
  const c = await pideClave('');
  console.log('\nADMIN_CLAVE_HASH=' + (await cifrarClave(c)));
}

/** Guarda una variable en Vercel (producción, sensible). El valor va por la entrada estándar. */
function ponerEnVercel(nombre, valor) {
  const r = spawnSync('vercel', ['env', 'add', nombre, 'production', '--force', '--yes'], { input: valor, encoding: 'utf8', shell: process.platform === 'win32' });
  if (r.status !== 0) {
    console.error(`  ✗ ${nombre}: ${(r.stderr || r.stdout || '').trim().split('\n').pop()}`);
    return false;
  }
  console.log(`  ✓ ${nombre}`);
  return true;
}

async function vercel() {
  console.log('Configurar el panel de LUCKY STORE en Vercel (proyecto enlazado en esta carpeta).');
  console.log('Lo que escribas oculto no se muestra ni se guarda en ningún archivo.\n');
  let usuario = '';
  for (let i = 0; i < 3 && !usuario; i++) {
    const u = (await pregunta('Usuario del panel (letras, números, punto o guion; 3 a 40): ')).trim();
    if (usuarioValido(u)) usuario = u;
    else console.log('  ✗ Usuario no válido.');
  }
  if (!usuario) process.exit(1);
  const clave = await pideClave(usuario);
  console.log('\nToken de GitHub (fine-grained, solo el repositorio DEIV0510/lucky, permiso «Contents: Read and write»).');
  const token = (await pregunta('Pega el token (Enter para no cambiarlo): ', true)).trim();
  if (token && !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) {
    console.error('  ✗ Eso no parece un token de GitHub. No se cambió nada.');
    process.exit(1);
  }
  console.log('\nGuardando en Vercel (producción)…');
  const ok = [
    ponerEnVercel('ADMIN_USUARIO', usuario),
    ponerEnVercel('ADMIN_CLAVE_HASH', await cifrarClave(clave)),
    // clave nueva: cierra cualquier sesión anterior
    ponerEnVercel('SESION_SECRETO', randomBytes(48).toString('base64url')),
    ...(token ? [ponerEnVercel('GITHUB_TOKEN', token)] : []),
  ].every(Boolean);
  if (!ok) {
    console.error('\nAlgo no se guardó. Revisa que estés en la carpeta del proyecto y con sesión en Vercel (vercel login).');
    process.exit(1);
  }
  console.log('\n✓ Listo. Se aplica en el próximo despliegue de producción.');
}

const ordenes = { hash, vercel };
if (!ordenes[orden]) {
  console.log('Uso: node scripts/admin.mjs vercel | hash');
  process.exit(1);
}
await ordenes[orden]();
rl.close();
