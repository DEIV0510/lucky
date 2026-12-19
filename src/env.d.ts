/// <reference types="astro/client" />

/** Clave para renovar al momento las páginas guardadas de la tienda (se crea al compilar; solo servidor). */
declare const __LUCKY_ISR__: string;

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
