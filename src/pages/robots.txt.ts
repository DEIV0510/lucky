import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = ({ site, locals }) => {
  const txt = locals.sitio.seo.indexar
    ? `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${new URL('/sitemap.xml', site).href}\n`
    : 'User-agent: *\nDisallow: /\n';
  return new Response(txt, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
