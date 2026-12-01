import { defineConfig } from 'astro/config';

// Dominio público: canonical, Open Graph, datos estructurados y sitemap salen con URL absoluta.
// PENDIENTE: cambiarlo por el dominio real o definir SITE_URL al compilar (variable de entorno en Vercel).
const site = process.env.SITE_URL || 'https://luckystore-zarzal.vercel.app';

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // CSS en línea: ninguna hoja bloqueante extra en el primer pintado.
    inlineStylesheets: 'always',
  },
  compressHTML: true,
  devToolbar: { enabled: false },
  server: { port: 5720, host: true },
  prefetch: false,
});
