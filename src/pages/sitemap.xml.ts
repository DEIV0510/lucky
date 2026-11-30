import type { APIRoute } from 'astro';
import { productos, urlProducto } from '../data/productos';

export const GET: APIRoute = ({ site }) => {
  const hoy = new Date().toISOString().slice(0, 10);
  const rutas = [
    { p: '/', prio: '1.0' },
    ...productos.map((x) => ({ p: urlProducto(x), prio: '0.9' })),
    { p: '/privacidad/', prio: '0.2' },
    { p: '/terminos/', prio: '0.2' },
    { p: '/cambios-y-devoluciones/', prio: '0.2' },
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rutas.map((r) => `  <url><loc>${new URL(r.p, site).href}</loc><lastmod>${hoy}</lastmod><priority>${r.prio}</priority></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
