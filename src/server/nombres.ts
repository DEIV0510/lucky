// Nombres de los archivos de fotos que genera el panel (sin rutas, sin «..»): u + 20 hex, versión y tamaño.
export const ARCHIVO_MEDIA = /^(u[0-9a-f]{20})-v(\d{1,5})-(\d{2,4}\.(?:avif|webp)|og\.jpg|i(?:32|48|180|192|512)\.png)$/;

/** Fotos subidas que usa un texto (sitio o borrador): nombres base u…-vN. */
export function basesUsadas(texto: string) {
  return new Set([...texto.matchAll(/\/media\/(u[0-9a-f]{20}-v\d+)/g)].map((m) => m[1]));
}
