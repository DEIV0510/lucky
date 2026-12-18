// Fotos subidas desde el panel. Solo nombres generados por el servidor (sin rutas, sin «..»),
// solo desde la carpeta de fotos y con el tipo correcto. Los nombres llevan versión: caché larga.
// Se sirven desde el middleware (antes del enrutado) porque /media/x.webp no lleva barra final.
import fs from 'node:fs';
import path from 'node:path';
import { RUTAS } from './entorno';
import { ARCHIVO_MEDIA } from './fotos';

const TIPOS: Record<string, string> = { avif: 'image/avif', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const NO = () => new Response('No encontrado', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function servirMedia(ruta: string, metodo: string) {
  const nombre = ruta.slice('/media/'.length);
  if (!ARCHIVO_MEDIA.test(nombre)) return NO();
  let datos: Buffer;
  try {
    datos = await fs.promises.readFile(path.join(RUTAS.fotos, nombre));
  } catch {
    return NO();
  }
  return new Response(metodo === 'HEAD' ? null : new Uint8Array(datos), {
    headers: {
      'Content-Type': TIPOS[nombre.split('.').pop()!],
      'Content-Length': String(datos.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
