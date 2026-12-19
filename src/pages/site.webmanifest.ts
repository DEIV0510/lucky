import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = ({ locals }) => {
  const s = locals.sitio;
  const i = s.marca.icono;
  const icono = (n: number) => (i ? `${i.base}-i${n}.png` : `/img/icon-${n}.png`);
  const m = {
    name: s.tienda.nombre,
    short_name: s.tienda.nombre.split(' ')[0].slice(0, 12),
    description: s.tienda.lema,
    lang: 'es-CO',
    start_url: '/',
    display: 'standalone',
    background_color: s.tema.colores.papel || '#f3f3ef',
    theme_color: s.tema.colores.tinta || '#0b0b0b',
    icons: [
      { src: icono(192), sizes: '192x192', type: 'image/png' },
      { src: icono(512), sizes: '512x512', type: 'image/png' },
      { src: icono(512), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' } });
};
