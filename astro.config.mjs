import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import { randomBytes } from 'node:crypto';

// Dominio público: canonical, Open Graph, datos estructurados y sitemap salen con URL absoluta.
const site = process.env.SITE_URL || 'https://luckystore-zarzal.vercel.app';

// La tienda se arma en el servidor con lo publicado (base de datos). En Vercel cada página queda guardada
// (ISR) y se renueva sola cada 10 minutos o al momento cuando el panel publica (con esta clave, que se crea
// en cada compilación y solo conoce el servidor). El panel (/admin) nunca se guarda. En un equipo propio, Node.
const enVercel = !!process.env.VERCEL;
const claveIsr = (process.env.LUCKY_ISR_CLAVE ??= randomBytes(32).toString('hex'));

export default defineConfig({
  site,
  output: 'server',
  adapter: enVercel
    ? vercel({
        // subir y procesar una foto + guardarla, o publicar y renovar las páginas, puede tardar unos segundos
        maxDuration: 60,
        isr: {
          expiration: 600,
          bypassToken: claveIsr,
          exclude: [/^\/admin(\/|$)/],
        },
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
    ssr: { external: ['node:sqlite', 'sharp', '@libsql/client'] },
    define: { __LUCKY_ISR__: JSON.stringify(claveIsr) },
  },
  compressHTML: true,
  devToolbar: { enabled: false },
  server: { port: 5720, host: true },
  prefetch: false,
});
