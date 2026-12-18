import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

// Dominio público: canonical, Open Graph, datos estructurados y sitemap salen con URL absoluta.
// En el servidor se define SITE_URL (variable de entorno). Sin ella se usa la dirección actual.
const site = process.env.SITE_URL || 'https://luckystore-zarzal.vercel.app';

export default defineConfig({
  site,
  // Todo se arma en el servidor con los datos de la base (src/server). El panel /admin los edita.
  output: 'server',
  adapter: node({ mode: 'standalone', bodySizeLimit: 700 * 1024 * 1024 }),
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // CSS en línea: ninguna hoja bloqueante extra en el primer pintado.
    inlineStylesheets: 'always',
  },
  security: {
    // El origen de los formularios lo revisa src/middleware.ts contra SITE_URL (detrás del proxy
    // el Host puede no coincidir y la revisión propia de Astro rechazaría todo).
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
