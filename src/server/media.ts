// Fotos subidas, vistas desde el panel y la vista previa: /admin/media/<nombre> (solo con sesión).
// Salen de la copia temporal de esta instancia o del borrador guardado. La tienda publicada no usa esto:
// sus fotos están en public/media (archivos estáticos).
// Solo nombres generados por el servidor (sin rutas, sin «..») y con el tipo correcto.
import fs from 'node:fs';
import path from 'node:path';
import { RUTAS } from './entorno';
import { ARCHIVO_MEDIA } from './nombres';
import { almacen } from './almacen';

const TIPOS: Record<string, string> = { avif: 'image/avif', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const NO = () => new Response('No encontrado', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

async function leer(nombre: string) {
  const local = path.join(RUTAS.fotos, nombre);
  try {
    return await fs.promises.readFile(local);
  } catch {}
  const datos = await almacen().foto(nombre);
  if (datos) {
    await fs.promises.mkdir(RUTAS.fotos, { recursive: true, mode: 0o700 });
    await fs.promises.writeFile(local, datos).catch(() => {});
  }
  return datos;
}

export async function servirMedia(nombre: string, metodo: string) {
  if (!ARCHIVO_MEDIA.test(nombre)) return NO();
  let datos: Buffer | null = null;
  try {
    datos = await leer(nombre);
  } catch (e) {
    console.error('[lucky] foto del borrador:', e instanceof Error ? e.message : e);
  }
  if (!datos) return NO();
  return new Response(metodo === 'HEAD' ? null : new Uint8Array(datos), {
    headers: {
      'Content-Type': TIPOS[nombre.split('.').pop()!],
      'Content-Length': String(datos.length),
      // el nombre lleva versión: no cambia nunca. «private»: solo el navegador del administrador
      'Cache-Control': 'private, max-age=31536000, immutable',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}
