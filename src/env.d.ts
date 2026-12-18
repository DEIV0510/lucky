/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** datos de la tienda: lo publicado, o el borrador en vista previa */
    sitio: import('./lib/tipos').Sitio;
    vistaPrevia: boolean;
    /** sesión del panel (solo si inició sesión) */
    admin?: import('./server/sesion').SesionActiva;
    /** mensaje de la acción anterior del panel */
    aviso?: { tipo: 'ok' | 'error'; texto: string };
    ip: string;
  }
}
