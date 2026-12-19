// Todas las peticiones al servidor pasan por aquí.
//  · Tienda: las páginas se arman con lo publicado (base de datos) y Vercel las guarda (ISR); al publicar
//    se renuevan al momento. Las fotos subidas salen por /media/ (solo las publicadas).
//  · /admin: exige sesión válida (si no, al inicio de sesión) y token CSRF en cada envío.
//  · Cada petición del panel trabaja sobre el borrador; si un envío lo cambia, se guarda al terminar.
//  · /admin/vista-previa/…: la tienda armada con el borrador, para revisar antes de publicar.
//  · Cabeceras de seguridad y CSP con la huella de cada <script>/<style> en línea (sin 'unsafe-inline').
import type { APIContext } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { createHash, timingSafeEqual } from 'node:crypto';
import { contexto, nuevoContexto, type Contexto } from './server/contexto';
import { publicado, borrador } from './server/sitio';
import { cargarPublicado, hayCopiaLeida } from './server/publicado';
import { validar, firmaValida, COOKIE_SESION, opcionesCookie } from './server/sesion';
import { ORIGENES, HTTPS, PRODUCCION, faltaConfigurar } from './server/entorno';
import { servirMedia, servirPublica } from './server/media';
import { rutaEncendida, INICIO_PANEL } from './server/secciones';
import { asegurar, guardar, enFila, descartar } from './server/borrador';
import { errorAlmacen } from './server/almacen';
import { COOKIE_AVISO } from './server/panel';

const VISTA = '/admin/vista-previa/';
// fotos sin publicar: /admin/media/?f=<archivo> (con ?f= Vercel la manda al servidor; con extensión al final no)
const MEDIA = '/admin/media/';

const iguales = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Encabezados que pone servidor.mjs (IP real y host) al correr en un equipo propio. Solo se creen si
// traen la firma secreta del proceso: un visitante no puede inventarlos. En Vercel no se usan.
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
export function csp(html: string, admin = false) {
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

const texto = (status: number, t: string, extra: Record<string, string> = {}) =>
  new Response(t, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex, nofollow', ...extra },
  });

/** En el panel y la vista previa, las fotos sin publicar salen por /admin/media; los enlaces de la vista previa siguen en ella. */
function ajustarHtml(html: string, vista: boolean) {
  let h = html.replace(/(["'\s,(])\/media\/(u[0-9a-f]{20}-v\d)/g, '$1/admin/media/?f=$2');
  if (vista)
    h = h.replace(/(\shref=")\/(?!\/|admin\/|_astro\/|img\/|fonts\/|media\/|video\/|marca\/|catalogo\/|site\.webmanifest|favicon|robots\.txt|sitemap\.xml)([^"]*)"/g, (_m, a: string, resto: string) => `${a}${VISTA}${resto}"`);
  return h;
}

async function terminar(res: Response, admin: boolean, vista: boolean) {
  const tipo = res.headers.get('content-type') || '';
  const h = new Headers(res.headers);
  cabeceras(h, admin);
  if (!tipo.startsWith('text/html')) return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  // solo en el panel las fotos van por /admin/media; la tienda usa /media (solo lo publicado)
  const html = admin ? ajustarHtml(await res.text(), vista) : await res.text();
  if (PRODUCCION) h.set('Content-Security-Policy', csp(html, admin));
  h.delete('Content-Length');
  return new Response(html, { status: res.status, headers: h });
}

/** Aviso de error en lugar del resultado de un envío que no se pudo guardar.
 *  El aviso va por ctx.cookies: Astro agrega esas cookies a la respuesta final, así que reemplaza
 *  el «guardado» que la página ya había dejado (una cabecera escrita a mano quedaría debajo). */
function fallaGuardado(ctx: APIContext, res: Response, mensaje: string) {
  if ((res.headers.get('content-type') || '').startsWith('application/json'))
    return new Response(JSON.stringify({ ok: false, error: mensaje }), { status: 409, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  const destino = res.headers.get('location') || ctx.url.pathname;
  ctx.cookies.set(COOKIE_AVISO, Buffer.from(JSON.stringify({ tipo: 'error', texto: mensaje.slice(0, 300) })).toString('base64url'), {
    path: '/admin/',
    httpOnly: true,
    sameSite: 'strict',
    secure: HTTPS,
    maxAge: 60,
  });
  return new Response(null, { status: 303, headers: { Location: destino, 'Cache-Control': 'no-store' } });
}

const LIMITE_CUERPO = (ruta: string) => (ruta.startsWith('/admin/') ? 20 * 1024 * 1024 : 32 * 1024);

export const onRequest = defineMiddleware(async (ctx, next) => {
  // páginas armadas al compilar (con lo que trae el código)
  if (ctx.isPrerendered) {
    ctx.locals.sitio = publicado();
    ctx.locals.vistaPrevia = false;
    ctx.locals.ip = '';
    return next();
  }

  const req = ctx.request;
  const ruta = ctx.url.pathname;
  const metodo = req.method;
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
  const esAdmin = ruta === '/admin' || ruta.startsWith('/admin/');

  if (!['GET', 'HEAD', 'POST'].includes(metodo)) return texto(405, 'Método no permitido.', { Allow: 'GET, HEAD, POST' });
  if (metodo === 'POST') {
    const cl = req.headers.get('content-length');
    // sin largo declarado (envío por partes) no se acepta: así el límite no se puede saltar
    if (cl === null || !/^\d{1,12}$/.test(cl)) return texto(411, 'Falta el tamaño del envío.');
    if (Number(cl) > LIMITE_CUERPO(ruta)) return texto(413, 'Envío demasiado grande.');
    if (!origenValido(req, fiable)) return texto(403, 'Origen no permitido.');
  }

  if (!esAdmin) {
    // la tienda no usa imágenes generadas al vuelo ni islas de servidor
    if (ruta.startsWith('/_image') || ruta.startsWith('/_server-islands')) return texto(404, 'No encontrado');
    if (ruta.startsWith('/media/')) {
      if (metodo === 'POST') return texto(405, 'Método no permitido.', { Allow: 'GET, HEAD' });
      return servirPublica(ruta.slice('/media/'.length), metodo);
    }
    if (metodo === 'POST') return texto(405, 'Método no permitido.', { Allow: 'GET, HEAD' });
    try {
      ctx.locals.sitio = await cargarPublicado();
    } catch (e) {
      console.error('[lucky] no se pudo leer lo publicado:', e instanceof Error ? e.message : e);
      // si esta instancia ya lo había leído, sigue con esa copia; si no, mejor un aviso que datos viejos
      if (!hayCopiaLeida()) return texto(503, 'La tienda no está disponible en este momento. Intenta de nuevo en un minuto.', { 'Retry-After': '60' });
      ctx.locals.sitio = publicado();
    }
    ctx.locals.vistaPrevia = false;
    return terminar(await next(), false, false);
  }

  const falta = faltaConfigurar();
  if (falta.length) {
    console.error(`[lucky] el panel no está configurado. Falta: ${falta.join(', ')}`);
    return texto(503, 'El panel todavía no está configurado en el servidor.');
  }

  const tokenSesion = ctx.cookies.get(COOKIE_SESION)?.value;

  // fotos del borrador: solo con sesión; no tocan la base (no esperan en la fila)
  if (ruta === MEDIA) {
    if (metodo === 'POST') return texto(405, 'Método no permitido.', { Allow: 'GET, HEAD' });
    if (!firmaValida(tokenSesion)) return texto(404, 'No encontrado');
    return servirMedia(ctx.url.searchParams.get('f') ?? '', metodo);
  }

  const c: Contexto = nuevoContexto(ip);
  return contexto.run(c, () =>
    enFila(async () => {
      try {
        // con sesión se revisa siempre la última versión; sin sesión, como mucho cada 30 s
        await asegurar(tokenSesion ? 0 : 30_000);
      } catch (e) {
        console.error('[lucky] no se pudo leer el borrador:', e instanceof Error ? e.message : e);
        return texto(503, 'El panel no pudo leer los datos guardados. Intenta de nuevo en un momento.', { 'Retry-After': '30' });
      }

      const sesion = validar(tokenSesion);
      const publica = ruta === '/admin/entrar/';
      if (!publica && !sesion) {
        if (tokenSesion) ctx.cookies.delete(COOKIE_SESION, opcionesCookie());
        if (metodo === 'POST') return texto(403, 'Sesión vencida. Vuelve a iniciar sesión.');
        const volver = ruta !== '/admin/' && /^\/admin\/[a-z0-9/_-]*$/.test(ruta) ? `?volver=${encodeURIComponent(ruta)}` : '';
        return ctx.redirect(`/admin/entrar/${volver}`, 303);
      }
      if (sesion) {
        ctx.locals.admin = sesion;
        if (sesion.renovada) ctx.cookies.set(COOKIE_SESION, sesion.renovada.valor, opcionesCookie(sesion.renovada.maxAge));
      }
      // secciones apagadas: ni se ven ni se pueden usar, aunque se escriba la URL
      if (sesion && !publica && !rutaEncendida(ruta)) {
        if (metodo === 'POST') return texto(404, 'Esta sección no está disponible.');
        return ctx.redirect(INICIO_PANEL, 303);
      }
      if (metodo === 'POST' && sesion && !publica) {
        let token = '';
        try {
          const tipo = req.headers.get('content-type') || '';
          if (tipo.startsWith('multipart/form-data') || tipo.startsWith('application/x-www-form-urlencoded')) token = String((await req.clone().formData()).get('_csrf') ?? '');
        } catch {
          return texto(400, 'Envío inválido.');
        }
        if (!token || !iguales(token, sesion.csrf)) return texto(403, 'El formulario venció. Recarga la página e intenta de nuevo.');
      }
      const aviso = ctx.cookies.get(COOKIE_AVISO)?.value;
      if (aviso && metodo === 'GET') {
        try {
          const a = JSON.parse(Buffer.from(aviso, 'base64url').toString('utf8'));
          if (typeof a?.texto === 'string') ctx.locals.aviso = { tipo: a.tipo === 'error' ? 'error' : 'ok', texto: a.texto.slice(0, 300) };
        } catch {}
        ctx.cookies.delete(COOKIE_AVISO, { path: '/admin/' });
      }

      const vista = !!sesion && (ruta === VISTA || ruta.startsWith(VISTA));
      ctx.locals.vistaPrevia = vista;
      ctx.locals.sitio = vista ? borrador() : await cargarPublicado().catch(() => publicado());

      let res: Response;
      try {
        res = await next();
      } catch (e) {
        console.error('[lucky] error en', ruta, e);
        res = texto(500, 'Algo salió mal. Intenta de nuevo en un momento.');
      }

      // un envío que cambió algo se guarda antes de responder (si no se pudo, se avisa y no queda nada a medias)
      if (metodo === 'POST' && sesion) {
        if (res.status >= 500) descartar();
        else {
          try {
            await guardar(c);
          } catch (e) {
            return fallaGuardado(ctx, res, errorAlmacen(e));
          }
        }
      }
      return terminar(res, true, vista);
    }),
  );
});
