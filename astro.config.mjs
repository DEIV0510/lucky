import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

// Dominio público: canonical, Open Graph, datos estructurados y sitemap salen con URL absoluta.
const site = process.env.SITE_URL || 'https://luckystore-zarzal.vercel.app';

// La tienda es estática (se arma con contenido/sitio.json, lo que publica el panel). En el servidor
// solo corre el panel /admin. En Vercel usa su adaptador; en un equipo propio, Node.
const enVercel = !!process.env.VERCEL;

export default defineConfig({
  site,
  output: 'server',
  adapter: enVercel
    ? vercel({
        // subir y procesar una foto + guardarla en GitHub puede tardar unos segundos
        maxDuration: 60,
      })
    : node({ mode: 'standalone', bodySizeLimit: 25 * 1024 * 1024 }),
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // CSS en línea: ninguna hoja bloqueante extra en el primer pintado.
    inlineStylesheets: 'always',
  },
  security: {
    // El origen de los formularios lo revisa src/middleware.ts (Origin contra el propio sitio).
    checkOrigin: false,
  },
  vite: {
    ssr: { external: ['node:sqlite', 'sharp'] },
  },
  compressHTML: true,
  devToolbar: { enabled: false },
  server: { port: 5720, host: true },
  prefetch: false,
});
