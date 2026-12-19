// Consola de administración (se corre en TU equipo, nunca desde la web):
//   npm run admin:vercel  → deja el panel funcionando en Vercel, de principio a fin: el usuario es fijo
//                           («lucky»), pide solo la contraseña (guarda solo su hash scrypt), crea la clave de las sesiones,
//                           vuelve a publicar la tienda y prueba que el panel abra. La base de datos
//                           (Turso) ya está conectada al proyecto: no hace falta ningún token.
//   npm run admin:web     → lo mismo, pero la contraseña se escribe en una página del navegador
//                           (http://127.0.0.1:5799, solo en este equipo) en vez de la terminal.
//   npm run admin:hash    → solo genera ADMIN_CLAVE_HASH (por ejemplo, para otro servidor)
// La contraseña nunca se guarda en archivos ni se muestra: se escribe oculta.
import { spawn, spawnSync } from 'node:child_process';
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
  await revisarVercel(true);
  // un solo usuario, fijo (el dueño pidió no tener que elegirlo); la contraseña la pone él
  const usuario = USUARIO;
  console.log(`Paso 1 · Tu contraseña. El usuario del panel es «${usuario}».`);
  const clave = await pideClave(usuario);
  await guardarYPublicar(usuario, await cifrarClave(clave));
}

/** Que la carpeta esté enlazada, la CLI lista y con sesión, y la base conectada. */
async function revisarVercel(puedeEntrar) {
  if (!usuarioValido(USUARIO)) {
    console.error('El usuario fijo no es válido. Revisa PANEL_USUARIO.');
    process.exit(1);
  }
  if (!fs.existsSync('.vercel/project.json')) {
    console.error('Esta carpeta no está enlazada con Vercel. Corre primero:  vercel link');
    process.exit(1);
  }
  if (!rutaVercel()) {
    console.error('No pude preparar la herramienta de Vercel. Revisa tu internet e intenta otra vez.');
    process.exit(1);
  }
  if (vc(['whoami']).status !== 0) {
    if (!puedeEntrar) {
      console.error('Primero entra a tu cuenta de Vercel:  vercel login');
      process.exit(1);
    }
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
}

/** Pasos 2 a 4: guarda las claves en Vercel (producción), vuelve a publicar y prueba el panel. */
async function guardarYPublicar(usuario, hashClave) {
  console.log('\nPaso 2 · Guardando en Vercel (producción)…');
  const ok = [
    ponerEnVercel('ADMIN_USUARIO', usuario),
    ponerEnVercel('ADMIN_CLAVE_HASH', hashClave),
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

/** Para la página: recibe el usuario y el hash (nunca la contraseña) por la entrada estándar. */
async function aplicar() {
  let d = {};
  try {
    d = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    /* abajo se rechaza */
  }
  if (!usuarioValido(d.usuario) || !/^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/.test(d.hash || '')) {
    console.error('Datos no válidos. No se cambió nada.');
    process.exit(1);
  }
  await revisarVercel(false);
  await guardarYPublicar(d.usuario, d.hash);
}

/** Página en este equipo (127.0.0.1) para escribir la contraseña en el navegador en vez de la terminal. */
async function web() {
  console.log('Revisando Vercel…');
  await revisarVercel(false);
  const http = await import('node:http');
  const { timingSafeEqual } = await import('node:crypto');
  const { fileURLToPath } = await import('node:url');
  const PUERTO = Number(process.env.PANEL_PUERTO || 5799);
  const HOSTS = new Set([`127.0.0.1:${PUERTO}`, `localhost:${PUERTO}`]);
  const ficha = randomBytes(32).toString('hex');
  let estado = 'formulario';
  let error = '';
  const salida = [];

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pagina = (res, codigo, cuerpo, refrescar = false) => {
    const n = randomBytes(16).toString('base64');
    res.writeHead(codigo, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${n}'; script-src 'nonce-${n}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      // same-origin: con no-referrer el navegador manda Origin: null en el formulario
      'Referrer-Policy': 'same-origin',
    });
    res.end(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${refrescar ? '<meta http-equiv="refresh" content="3">' : ''}<title>Panel LUCKY STORE</title><style nonce="${n}">
*{box-sizing:border-box;margin:0}body{font:16px/1.5 "Segoe UI",system-ui,sans-serif;background:#f4f4f1;color:#111;min-height:100vh;display:grid;place-items:center;padding:24px}
main{background:#fff;border:1px solid #ddd;width:100%;max-width:440px;padding:32px}
h1{font-size:13px;letter-spacing:.18em;font-weight:600}h2{font-size:24px;font-weight:600;margin:6px 0 20px}
label{display:block;font-size:14px;font-weight:600;margin:16px 0 6px}input[type=password],input[type=text]{width:100%;font:inherit;padding:12px;border:1px solid #999;border-radius:0}
input[readonly]{background:#f4f4f1;border-color:#ddd}.ver{display:flex;gap:8px;align-items:center;font-weight:400;margin-top:12px}
p.ayuda{font-size:13px;color:#555;margin-top:6px}button{width:100%;margin-top:24px;padding:14px;font:inherit;font-weight:600;background:#111;color:#fff;border:0;border-radius:0;cursor:pointer}
.error{background:#fdecea;border-left:3px solid #b3261e;padding:10px 12px;font-size:14px;margin-bottom:8px}.ok{background:#edf6ea;border-left:3px solid #2e7d32;padding:10px 12px}
ul{list-style:none;padding:0;margin:16px 0;font-size:14px}li{padding:4px 0;border-bottom:1px solid #eee}a{color:#111}
</style></head><body><main><h1>LUCKY STORE</h1>${cuerpo.split('__N__').join(n)}</main></body></html>`);
  };
  const formulario = (res, codigo = 200) =>
    pagina(
      res,
      codigo,
      `<h2>Contraseña del panel</h2>${error ? `<p class="error">${esc(error)}</p>` : ''}
<form method="post" action="/guardar" autocomplete="on">
<input type="hidden" name="ficha" value="${ficha}">
<label for="u">Usuario</label><input id="u" type="text" name="usuario" value="${esc(USUARIO)}" readonly autocomplete="username">
<label for="c">Contraseña</label><input id="c" type="password" name="clave" required minlength="12" maxlength="200" autocomplete="new-password" autofocus>
<p class="ayuda">Mínimo 12 caracteres. Mezcla letras con números o símbolos. No puede llevar «${esc(USUARIO)}».</p>
<label for="r">Repítela</label><input id="r" type="password" name="repetida" required minlength="12" maxlength="200" autocomplete="new-password">
<label class="ver"><input type="checkbox" id="ver"> Mostrar lo que escribo</label>
<button type="submit">Guardar y activar el panel</button>
<p class="ayuda">Se guarda solo cifrada en Vercel. No queda escrita en ningún archivo.</p>
</form><script nonce="__N__">document.getElementById('ver').addEventListener('change',function(e){for(const i of document.querySelectorAll('#c,#r'))i.type=e.target.checked?'text':'password'})</script>`,
    );
  const ver = (res) => {
    const lineas = salida.map((l) => `<li>${esc(l)}</li>`).join('');
    if (estado === 'trabajando') return pagina(res, 200, `<h2>Activando el panel…</h2><p>Esto tarda 1 a 2 minutos. No cierres esta página.</p><ul>${lineas}</ul>`, true);
    if (estado === 'listo')
      return pagina(res, 200, `<h2>Listo</h2><p class="ok">El panel ya está activo.</p><ul>${lineas}</ul><p>Entra a <a href="${esc(SITIO)}/admin/">${esc(SITIO.replace(/^https?:\/\//, ''))}/admin/</a> con el usuario <b>${esc(USUARIO)}</b> y tu contraseña. Ya puedes cerrar esta página.</p>`);
    return pagina(res, 200, `<h2>No se pudo terminar</h2><ul>${lineas}</ul><form method="post" action="/otra-vez"><input type="hidden" name="ficha" value="${ficha}"><button type="submit">Intentar de nuevo</button></form>`);
  };
  const leerCuerpo = (req) =>
    new Promise((ok, mal) => {
      let t = '';
      req.setEncoding('utf8');
      req.on('data', (c) => {
        t += c;
        if (t.length > 4096) {
          mal(new Error('grande'));
          req.destroy();
        }
      });
      req.on('end', () => ok(new URLSearchParams(t)));
      req.on('error', mal);
    });
  const mismaFicha = (v) => typeof v === 'string' && v.length === ficha.length && timingSafeEqual(Buffer.from(v), Buffer.from(ficha));

  const servidor = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || '';
      // solo este equipo, con su propio nombre (evita que otra página use esta)
      if (!HOSTS.has(host)) return res.writeHead(400).end();
      const ruta = new URL(req.url || '/', 'http://x').pathname;
      if (req.method === 'GET' && ruta === '/') return estado === 'formulario' ? formulario(res) : (res.writeHead(303, { Location: '/estado' }), res.end());
      if (req.method === 'GET' && ruta === '/estado') return estado === 'formulario' ? (res.writeHead(303, { Location: '/' }), res.end()) : ver(res);
      if (req.method !== 'POST') return res.writeHead(404).end();
      const origen = req.headers.origin;
      if ((origen && origen !== `http://${host}`) || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return res.writeHead(403).end();
      const b = await leerCuerpo(req);
      if (!mismaFicha(b.get('ficha'))) return res.writeHead(403).end();
      if (ruta === '/otra-vez' && estado === 'error') {
        estado = 'formulario';
        error = '';
        salida.length = 0;
        return res.writeHead(303, { Location: '/' }).end();
      }
      if (ruta !== '/guardar' || estado !== 'formulario') return res.writeHead(303, { Location: '/estado' }).end();
      const clave = b.get('clave') || '';
      error = claveDebil(clave, USUARIO) || (clave !== (b.get('repetida') || '') ? 'Las dos contraseñas no coinciden.' : '');
      if (error) return formulario(res, 400);
      estado = 'trabajando';
      const hashClave = await cifrarClave(clave);
      const hijo = spawn(process.execPath, [fileURLToPath(import.meta.url), 'aplicar'], { stdio: ['pipe', 'pipe', 'pipe'] });
      const anotar = (d) => {
        for (const l of String(d).replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/)) if (l.trim()) salida.push(l.trim());
      };
      hijo.stdout.on('data', anotar);
      hijo.stderr.on('data', anotar);
      hijo.on('close', (codigo) => {
        estado = codigo === 0 ? 'listo' : 'error';
        console.log(codigo === 0 ? 'Listo: el panel quedó activo.' : 'No se pudo terminar (ver la página).');
        if (codigo === 0) setTimeout(() => process.exit(0), 10 * 60 * 1000);
      });
      hijo.stdin.end(JSON.stringify({ usuario: USUARIO, hash: hashClave }));
      console.log('Contraseña recibida: guardando en Vercel…');
      res.writeHead(303, { Location: '/estado' }).end();
    } catch {
      if (!res.headersSent) res.writeHead(400).end();
    }
  });
  servidor.listen(PUERTO, '127.0.0.1', () => console.log(`Abre en el navegador:  http://127.0.0.1:${PUERTO}/`));
  // si nadie la usa en una hora, se cierra sola
  setTimeout(() => estado === 'formulario' && process.exit(0), 60 * 60 * 1000).unref();
}

const ordenes = { hash, vercel, web, aplicar };
if (!ordenes[orden]) {
  console.log('Uso: node scripts/admin.mjs vercel | web | hash');
  process.exit(1);
}
await ordenes[orden]();
rl?.close();
