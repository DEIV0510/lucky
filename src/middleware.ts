// Todas las peticiones pasan por aquí:
//  · /admin: exige sesión válida (si no, al inicio de sesión) y token CSRF en cada envío.
//  · Formularios y API: el origen debe ser el propio sitio.
//  · Tienda: datos publicados (o el borrador si el administrador está en vista previa).
//  · Cabeceras de seguridad y CSP con la huella de cada <script>/<style> en línea (sin 'unsafe-inline').
//  · Páginas públicas en memoria hasta la próxima publicación, comprimidas.
import { defineMiddleware } from 'astro:middleware';
import { createHash, timingSafeEqual } from 'node:crypto';
import zlib from 'node:zlib';
import { iniciar } from './server/inicio';
import { contexto } from './server/contexto';
import { publicado, borrador, versionPublica } from './server/sitio';
import { validar, COOKIE_SESION, COOKIE_VISTA, opcionesCookie } from './server/sesion';
import { ORIGENES, HTTPS, PRODUCCION } from './server/entorno';
import { enRestauracion } from './server/respaldos';
import { hoyColombia } from './lib/banners';
import { servirMedia } from './server/media';
import { rutaEncendida, INICIO_PANEL } from './server/secciones';

const COOKIE_AVISO = 'lucky_aviso';

const iguales = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Encabezados que pone servidor.mjs (IP real y host). Solo se creen si traen la firma
// secreta del proceso: un visitante no puede inventarlos.
const deServidor = (req: Request) => {
  const firma = (globalThis as { __luckyFirma?: string }).__luckyFirma;
  const h = req.headers.get('x-lucky-firma');
  return !!firma && !!h && iguales(h, firma);
};

function origenValido(req: Request, fiable: boolean) {
  const origen = req.headers.get('origin');
  if (origen) {
    if (ORIGENES.has(origen)) return true;
    // mismo host al que llegó la petición (un sitio ajeno no puede cambiar el Host del navegador)
    const host = (fiable && req.headers.get('x-lucky-host')) || req.headers.get('host') || '';
    try {
      return !!host && new URL(origen).host === host;
    } catch {
      return false;
    }
  }
  // navegadores sin Origin: se acepta solo si dicen explícitamente que es del mismo sitio
  return req.headers.get('sec-fetch-site') === 'same-origin';
}

const sha = (s: string) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
function csp(html: string, admin = false) {
  const scripts = new Set<string>();
  const estilos = new Set<string>();
  for (const [, attrs, codigo] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(attrs) || /type="?application\/(ld\+)?json/.test(attrs)) continue;
    scripts.add(sha(codigo));
  }
  for (const [, css] of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) estilos.add(sha(css));
  return [
    "default-src 'self'",
    `script-src 'self' ${[...scripts].join(' ')}`.trim(),
    `style-src 'self' ${[...estilos].join(' ')}`.trim(),
    // en el panel, blob: deja ver la foto elegida antes de subirla
    `img-src 'self' data:${admin ? ' blob:' : ''}`,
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
    ...(HTTPS ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

function cabeceras(h: Headers, admin: boolean) {
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', admin ? 'same-origin' : 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  h.set('X-Permitted-Cross-Domain-Policies', 'none');
  if (HTTPS) h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  if (admin) {
    h.set('Cache-Control', 'no-store');
    h.set('X-Robots-Tag', 'noindex, nofollow');
  }
}

// ─── páginas públicas en memoria ───
interface Guardada {
  status: number;
  headers: [string, string][];
  cuerpo: Buffer;
  br?: Buffer;
  gz?: Buffer;
}
const G = globalThis as unknown as { __luckyHtml?: { v: string; m: Map<string, Guardada> } };
const memoria = (G.__luckyHtml ??= { v: '', m: new Map() });
const MAX_PAGINAS = 400;

function responder(g: Guardada, req: Request) {
  const h = new Headers(g.headers);
  const acepta = req.headers.get('accept-encoding') || '';
  let cuerpo: Buffer = g.cuerpo;
  if (g.cuerpo.length > 1024) {
    if (/\bbr\b/.test(acepta)) {
      g.br ??= zlib.brotliCompressSync(g.cuerpo, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } });
      cuerpo = g.br;
      h.set('Content-Encoding', 'br');
    } else if (/\bgzip\b/.test(acepta)) {
      g.gz ??= zlib.gzipSync(g.cuerpo, { level: 6 });
      cuerpo = g.gz;
      h.set('Content-Encoding', 'gzip');
    }
    h.set('Vary', 'Accept-Encoding');
  }
  h.set('Content-Length', String(cuerpo.length));
  return new Response(req.method === 'HEAD' ? null : new Uint8Array(cuerpo), { status: g.status, headers: h });
}

const LIMITE_CUERPO = (ruta: string) =>
  ruta.startsWith('/admin/respaldos/') ? 600 * 1024 * 1024 : ruta.startsWith('/admin/') ? 80 * 1024 * 1024 : 32 * 1024;

export const onRequest = defineMiddleware(async (ctx, next) => {
  const req = ctx.request;
  const url = ctx.url;
  const ruta = url.pathname;
  const fiable = deServidor(req);
  let ip = (fiable && req.headers.get('x-lucky-ip')) || '';
  if (!ip) {
    try {
      ip = ctx.clientAddress;
    } catch {
      ip = '0.0.0.0';
    }
  }
  ctx.locals.ip = ip;

  return contexto.run({ ip }, async () => {
    try {
      iniciar();
    } catch (e) {
      console.error('[lucky] no se pudo abrir la base de datos:', e);
      return new Response('El sitio no está disponible en este momento.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' } });
    }
    const metodo = req.method;
    const esAdmin = ruta === '/admin' || ruta.startsWith('/admin/');
    const esApi = ruta.startsWith('/api/');

    if (!['GET', 'HEAD', 'POST'].includes(metodo)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD, POST' } });
    if (ruta.startsWith('/media/')) return metodo === 'POST' ? new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } }) : servirMedia(ruta, metodo);
    if (enRestauracion() && !esAdmin) return new Response('Estamos actualizando la tienda. Vuelve en un minuto.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '30' } });

    if (metodo === 'POST') {
      const cl = req.headers.get('content-length');
      // sin largo declarado (envío por partes) no se acepta: así el límite no se puede saltar
      if (cl === null || !/^\d{1,12}$/.test(cl)) return new Response('Falta el tamaño del envío.', { status: 411 });
      const largo = Number(cl);
      if (largo > LIMITE_CUERPO(ruta)) return new Response('Envío demasiado grande.', { status: 413 });
      if (!origenValido(req, fiable)) return new Response('Origen no permitido.', { status: 403 });
    }

    // ─── panel ───
    let sesion = null as ReturnType<typeof validar>;
    const tokenSesion = ctx.cookies.get(COOKIE_SESION)?.value;
    if (esAdmin || ctx.cookies.get(COOKIE_VISTA)?.value === '1') sesion = validar(tokenSesion);

    if (esAdmin) {
      const publica = ruta === '/admin/entrar/';
      if (!publica && !sesion) {
        if (tokenSesion) ctx.cookies.delete(COOKIE_SESION, opcionesCookie());
        if (metodo === 'POST') return new Response('Sesión vencida. Vuelve a iniciar sesión.', { status: 403 });
        const volver = ruta !== '/admin/' && /^\/admin\/[a-z0-9/_-]*$/.test(ruta) ? `?volver=${encodeURIComponent(ruta)}` : '';
        return ctx.redirect(`/admin/entrar/${volver}`, 303);
      }
      if (sesion) ctx.locals.admin = sesion;
      // secciones apagadas: ni se ven ni se pueden usar, aunque se escriba la URL
      if (sesion && !publica && !rutaEncendida(ruta)) {
        if (metodo === 'POST') return new Response('Esta sección no está disponible.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        return ctx.redirect(INICIO_PANEL, 303);
      }
      if (metodo === 'POST' && sesion && !publica) {
        let token = '';
        try {
          const tipo = req.headers.get('content-type') || '';
          if (tipo.startsWith('multipart/form-data') || tipo.startsWith('application/x-www-form-urlencoded')) token = String((await req.clone().formData()).get('_csrf') ?? '');
        } catch {
          return new Response('Envío inválido.', { status: 400 });
        }
        if (!token || !iguales(token, sesion.csrf)) return new Response('El formulario venció. Recarga la página e intenta de nuevo.', { status: 403 });
      }
      const aviso = ctx.cookies.get(COOKIE_AVISO)?.value;
      if (aviso && metodo === 'GET') {
        try {
          const a = JSON.parse(Buffer.from(aviso, 'base64url').toString('utf8'));
          if (typeof a?.texto === 'string') ctx.locals.aviso = { tipo: a.tipo === 'error' ? 'error' : 'ok', texto: a.texto.slice(0, 300) };
        } catch {}
        ctx.cookies.delete(COOKIE_AVISO, { path: '/admin/' });
      }
    }

    // ─── datos de la tienda ───
    const pideVista = ctx.cookies.get(COOKIE_VISTA)?.value === '1';
    const previa = !esAdmin && !!sesion && pideVista;
    if (pideVista && !sesion) ctx.cookies.delete(COOKIE_VISTA, opcionesCookie());
    ctx.locals.vistaPrevia = previa;
    if (previa) ctx.locals.admin = sesion!;
    ctx.locals.sitio = previa ? borrador() : publicado();

    // ─── página pública en memoria ───
    const cacheable = !esAdmin && !esApi && !previa && (metodo === 'GET' || metodo === 'HEAD') && !ruta.startsWith('/media/');
    const clave = `${ruta}${url.search}`;
    if (cacheable) {
      // cambia al publicar, al mover inventario y al cambiar el día (banners programados)
      const v = `${versionPublica()}|${hoyColombia()}`;
      if (memoria.v !== v) {
        memoria.v = v;
        memoria.m.clear();
      }
      const g = memoria.m.get(clave);
      if (g) {
        memoria.m.delete(clave);
        memoria.m.set(clave, g);
        return responder(g, req);
      }
    }

    let res: Response;
    try {
      res = await next();
    } catch (e) {
      console.error('[lucky] error en', ruta, e);
      res = new Response('Algo salió mal. Intenta de nuevo en un momento.', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    const tipo = res.headers.get('content-type') || '';
    if (!tipo.startsWith('text/html')) {
      const h = new Headers(res.headers);
      cabeceras(h, esAdmin);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    }

    const html = await res.text();
    const h = new Headers(res.headers);
    cabeceras(h, esAdmin || previa);
    if (PRODUCCION) h.set('Content-Security-Policy', csp(html, esAdmin));
    h.delete('Content-Length');
    const g: Guardada = { status: res.status, headers: [...h.entries()].filter(([k]) => k !== 'set-cookie'), cuerpo: Buffer.from(html, 'utf8') };
    // las cookies (inicio de sesión, avisos) se pasan tal cual: nunca se guardan en memoria
    const cookies = res.headers.getSetCookie?.() ?? [];
    if (cacheable && res.status === 200 && !cookies.length) {
      memoria.m.set(clave, g);
      if (memoria.m.size > MAX_PAGINAS) memoria.m.delete(memoria.m.keys().next().value!);
    }
    const r = responder(g, req);
    for (const c of cookies) r.headers.append('Set-Cookie', c);
    return r;
  });
});
