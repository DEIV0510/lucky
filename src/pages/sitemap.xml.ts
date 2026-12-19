import type { APIRoute } from 'astro';

export const prerender = false;
import { urlProducto, urlCategoria, urlPrenda, deCategoria } from '../lib/sitio';

export const GET: APIRoute = ({ site, locals }) => {
  const s = locals.sitio;
  const hoy = new Date().toISOString().slice(0, 10);
  const rutas = s.seo.indexar
    ? [
        { p: '/', prio: '1.0' },
        { p: '/hombre/', prio: '0.9' },
        ...s.productos.map((x) => ({ p: urlProducto(x), prio: '0.9' })),
        { p: '/mujer/', prio: '0.9' },
        ...s.categorias.filter((c) => deCategoria(s, c.id).length).map((c) => ({ p: urlCategoria(c.id), prio: '0.8' })),
        ...s.prendas.map((x) => ({ p: urlPrenda(x), prio: '0.6' })),
        ...s.paginas.map((x) => ({ p: `/${x.slug}/`, prio: '0.2' })),
      ]
    : [];
  const esc = (u: string) => u.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rutas.map((r) => `  <url><loc>${esc(new URL(r.p, site).href)}</loc><lastmod>${hoy}</lastmod><priority>${r.prio}</priority></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
