// Fotos sin publicar (panel y vista previa): las sirve el middleware (/admin/media/?f=<archivo>).
// Esta ruta existe para que el servidor reciba esas peticiones; si llega aquí, el archivo no existe.
import type { APIRoute } from 'astro';

export const prerender = false;
export const GET: APIRoute = () => new Response('No encontrado', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
