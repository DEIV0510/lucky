// Consola de administración (se corre en TU equipo, nunca desde la web):
//   npm run admin:vercel  → deja el panel funcionando en Vercel, de principio a fin: el usuario es fijo
//                           («lucky»), pide solo la contraseña (guarda solo su hash scrypt), crea la clave de las sesiones,
//                           vuelve a publicar la tienda y prueba que el panel abra. La base de datos
//                           (Turso) ya está conectada al proyecto: no hace falta ningún token.
//   npm run admin:hash    → solo genera ADMIN_CLAVE_HASH (por ejemplo, para otro servidor)
// La contraseña nunca se guarda en archivos ni se muestra: se escribe oculta.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { cifrarClave, claveDebil, usuarioValido } from '../src/server/clave.mjs';

const SITIO = (process.env.SITE_URL || 'https://luckystore-zarzal.vercel.app').replace(/\/+$/, '');
const USUARIO = (process.env.PANEL_USUARIO || 'lucky').trim();
const orden = process.argv[2];

// ─── preguntas (lo oculto no se muestra al escribir) ───
// (se crea en la primera pregunta: antes, «vercel login» puede necesitar la terminal para él solo)
let rl = null;
let oculto = false;
const lineas = [];
let esperando = null;
function lector() {
  if (rl) return rl;
  rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const escribir = rl._writeToOutput?.bind(rl);
  if (escribir) rl._writeToOutput = (s) => (oculto && !s.startsWith('\r\n') && !s.startsWith('\n') ? undefined : escribir(s));
  rl.on('line', (l) => (esperando ? (esperando(l), (esperando = null)) : lineas.push(l)));
  rl.on('close', () => esperando?.(null));
  return rl;
}
function pregunta(texto, ocultar = false) {
  lector();
  process.stdout.write(texto);
  oculto = ocultar && process.stdin.isTTY;
  return new Promise((ok) => {
    const fin = (l) => {
      // en una terminal real, readline ya pasa a la línea siguiente al presionar Enter
      oculto = false;
      if (l === null) {
        console.error('\nCancelado. No se cambió nada.');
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
    const c = await pregunta('Contraseña del panel (mínimo 12 caracteres, no se ve al escribir): ', true);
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

// ─── Vercel (CLI) ───
const OP = { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 };
// en Windows los comandos de npm son .cmd: se corren con cmd.exe (los argumentos son fijos, sin datos del usuario)
const cmd = (linea, entrada) => spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${linea}"`], { ...OP, input: entrada ?? '', windowsVerbatimArguments: true });

/** Dónde está la CLI de Vercel: en el PATH o, si esta terminal no lo tiene, en la carpeta global de npm. */
let binVercel = null;
function rutaVercel() {
  if (binVercel !== null) return binVercel;
  const prueba = (b) => (process.platform === 'win32' ? cmd(`${b} --version`) : spawnSync(b, ['--version'], OP)).status === 0;
  const candidatos = ['vercel'];
  if (process.platform === 'win32') {
    const npmGlobal = cmd('npm prefix -g').stdout?.trim();
    for (const dir of [npmGlobal, process.env.APPDATA && `${process.env.APPDATA}\\npm`].filter(Boolean)) {
      const f = `${dir}\\vercel.cmd`;
      if (fs.existsSync(f)) candidatos.push(`"${f}"`);
    }
  }
  binVercel = candidatos.find(prueba) || '';
  if (!binVercel) {
    // esta terminal no tiene la CLI: se usa por npx, en la versión con la que se probó este asistente
    console.log('Preparando la herramienta de Vercel (la primera vez tarda un poco)…');
    const npx = `${process.platform === 'win32' ? 'npx.cmd' : 'npx'} --yes vercel@54.5.1`;
    const ok = process.platform === 'win32' ? cmd(`${npx} --version`).status === 0 : spawnSync('sh', ['-c', `${npx} --version`], OP).status === 0;
    if (ok) binVercel = npx;
  }
  return binVercel;
}

/** Corre la CLI de Vercel. El valor secreto va por la entrada estándar, nunca en la línea de comandos. */
function vc(args, entrada) {
  const b = rutaVercel();
  if (!b) return { status: 1, stdout: '', stderr: 'No encontré la CLI de Vercel. Instálala con:  npm i -g vercel' };
  if (process.platform === 'win32') return cmd([b, ...args].join(' '), entrada);
  return spawnSync('sh', ['-c', [b, ...args].join(' ')], { ...OP, input: entrada ?? '' });
}
const ultimaLinea = (r) => (r.stderr || r.stdout || r.error?.message || '').trim().split('\n').filter(Boolean).pop() || 'sin detalle';

function ponerEnVercel(nombre, valor) {
  const r = vc(['env', 'add', nombre, 'production', '--force', '--yes'], valor);
  if (r.status !== 0) {
    console.error(`  ✗ ${nombre}: ${ultimaLinea(r)}`);
    return false;
  }
  console.log(`  ✓ ${nombre}`);
  return true;
}

/** Vuelve a publicar la última versión de producción para que tome las claves nuevas. */
function redesplegar() {
  const l = vc(['list', '--environment', 'production', '--format', 'json']);
  let url = '';
  try {
    url = JSON.parse(l.stdout.slice(l.stdout.indexOf('{'))).deployments?.find((d) => d.target === 'production' && /READY/i.test(d.state || d.readyState || ''))?.url || '';
  } catch {
    /* abajo se avisa */
  }
  if (!url) {
    console.error(`  ✗ No encontré la publicación actual (${ultimaLinea(l)}).`);
    return false;
  }
  const r = vc(['redeploy', url, '--target', 'production']);
  if (r.status !== 0) {
    console.error(`  ✗ ${ultimaLinea(r)}`);
    return false;
  }
  console.log('  ✓ Publicada de nuevo.');
  return true;
}

async function panelResponde() {
  for (let i = 0; i < 12; i++) {
    try {
      const r = await fetch(`${SITIO}/admin/entrar/`, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
      if (r.status === 200) return true;
    } catch {
      /* se reintenta */
    }
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  return false;
}

async function vercel() {
  console.log('Configurar el panel de LUCKY STORE en Vercel.');
  console.log('Lo que escribas oculto no se muestra ni se guarda en ningún archivo.\n');
  if (!fs.existsSync('.vercel/project.json')) {
    console.error('Esta carpeta no está enlazada con Vercel. Corre primero:  vercel link');
    process.exit(1);
  }
  if (!rutaVercel()) {
    console.error('No pude preparar la herramienta de Vercel. Revisa tu internet e intenta otra vez.');
    process.exit(1);
  }
  if (vc(['whoami']).status !== 0) {
    console.log('Primero hay que entrar a tu cuenta de Vercel (solo esta vez). Sigue lo que aparece abajo:\n');
    const b = rutaVercel();
    const l =
      process.platform === 'win32'
        ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${b} login"`], { stdio: 'inherit', windowsVerbatimArguments: true })
        : spawnSync('sh', ['-c', `${b} login`], { stdio: 'inherit' });
    if (l.status !== 0 || vc(['whoami']).status !== 0) {
      console.error('\nNo se pudo entrar a Vercel. Corre esto otra vez cuando quieras.');
      process.exit(1);
    }
    console.log('');
  }

  // la base de datos (Turso) la conecta Vercel al proyecto; sin ella el panel no tiene dónde guardar
  const lista = vc(['env', 'ls', 'production']);
  if (lista.status === 0 && !/\bTURSO_DATABASE_URL\b/.test(lista.stdout)) {
    console.error('Falta la base de datos de la tienda en Vercel (Turso conectada al proyecto). No se cambió nada.');
    process.exit(1);
  }

  // un solo usuario, fijo (el dueño pidió no tener que elegirlo); la contraseña la pone él
  const usuario = USUARIO;
  if (!usuarioValido(usuario)) {
    console.error('El usuario fijo no es válido. Revisa PANEL_USUARIO.');
    process.exit(1);
  }
  console.log(`Paso 1 · Tu contraseña. El usuario del panel es «${usuario}».`);
  const clave = await pideClave(usuario);

  console.log('\nPaso 2 · Guardando en Vercel (producción)…');
  const ok = [
    ponerEnVercel('ADMIN_USUARIO', usuario),
    ponerEnVercel('ADMIN_CLAVE_HASH', await cifrarClave(clave)),
    // clave nueva: cierra cualquier sesión anterior
    ponerEnVercel('SESION_SECRETO', randomBytes(48).toString('base64url')),
  ].every(Boolean);
  if (!ok) {
    console.error('\nAlgo no se guardó. Revisa tu sesión en Vercel (vercel login) y corre esto otra vez.');
    process.exit(1);
  }

  console.log('\nPaso 3 · Publicando la tienda otra vez para que tome las claves (1 a 2 minutos)…');
  if (!redesplegar()) {
    console.error('\nLas claves quedaron guardadas, pero falta volver a publicar: Vercel → Deployments → el último → Redeploy.');
    process.exit(1);
  }

  process.stdout.write('\nPaso 4 · Probando el panel… ');
  if (await panelResponde()) {
    console.log('✓\n');
    console.log(`Listo. Entra a ${SITIO}/admin/ con el usuario «${usuario}» y tu contraseña.`);
  } else {
    console.log('✗\n');
    console.error(`El panel no respondió todavía. Abre ${SITIO}/admin/ en un minuto; si dice «no configurado», corre esto otra vez.`);
    process.exit(1);
  }
}

const ordenes = { hash, vercel };
if (!ordenes[orden]) {
  console.log('Uso: node scripts/admin.mjs vercel | hash');
  process.exit(1);
}
await ordenes[orden]();
rl?.close();
