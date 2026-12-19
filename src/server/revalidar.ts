// Después de publicar: las páginas de la tienda se vuelven a armar al momento con lo nuevo.
// En Vercel las páginas quedan guardadas (ISR) y se renuevan solas cada 10 minutos; con la clave de
// renovación (se crea al compilar, nunca sale del servidor) se renuevan ya, sin esperar.
import { EN_VERCEL, SITE_URL } from './entorno';
import { urlProducto, urlCategoria, urlPrenda, deCategoria } from '../lib/sitio';
import type { Sitio } from '../lib/tipos';

const TOKEN = typeof __LUCKY_ISR__ === 'string' ? __LUCKY_ISR__ : '';

/** Todas las direcciones públicas de un sitio armado. */
export function rutasDe(s: Sitio) {
  return [
    '/',
    '/hombre/',
    '/mujer/',
    ...s.productos.map((p) => urlProducto(p)),
    ...s.categorias.filter((c) => deCategoria(s, c.id).length).map((c) => urlCategoria(c.id)),
    ...s.prendas.map((p) => urlPrenda(p)),
    ...s.paginas.map((p) => `/${p.slug}/`),
    '/sitemap.xml',
    '/robots.txt',
    '/site.webmanifest',
  ];
}

/** Pide a Vercel que vuelva a armar esas páginas. Devuelve cuántas quedaron listas. */
export async function revalidar(rutas: string[], limiteMs = 40_000) {
  const lista = [...new Set(rutas)];
  // solo en producción: las vistas previas de Vercel piden inicio de sesión y se renuevan solas
  if (!EN_VERCEL || process.env.VERCEL_ENV !== 'production' || !SITE_URL || TOKEN.length < 32) return { listas: 0, total: lista.length, aplica: false };
  const fin = Date.now() + limiteMs;
  let i = 0;
  let listas = 0;
  await Promise.all(
    Array.from({ length: Math.min(12, lista.length) }, async () => {
      while (i < lista.length && Date.now() < fin) {
        const ruta = lista[i++];
        try {
          const r = await fetch(SITE_URL + ruta, { headers: { 'x-prerender-revalidate': TOKEN }, signal: AbortSignal.timeout(Math.max(1000, Math.min(20_000, fin - Date.now()))) });
          await r.arrayBuffer();
          if (r.ok || r.status === 404) listas++;
        } catch {
          /* se renueva sola en unos minutos */
        }
      }
    }),
  );
  return { listas, total: lista.length, aplica: true };
}
