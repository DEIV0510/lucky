// Descarga de una copia de seguridad (solo con sesión: el middleware ya lo exige para todo /admin/).
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { APIRoute } from 'astro';
import { rutaRespaldo } from '../../../server/respaldos';
import { registrar } from '../../../server/auditoria';

export const GET: APIRoute = async ({ url, locals }) => {
  const admin = locals.admin;
  if (!admin) return new Response('No autorizado', { status: 403 });
  const nombre = url.searchParams.get('archivo') || '';
  const ruta = rutaRespaldo(nombre);
  if (!ruta) return new Response('No existe', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const st = await fs.promises.stat(ruta);
  registrar(admin.id, 'descargar', 'respaldo', nombre, `Descargó la copia ${nombre}`);
  return new Response(Readable.toWeb(fs.createReadStream(ruta)) as ReadableStream, {
    headers: {
      'content-type': 'application/gzip',
      'content-length': String(st.size),
      'content-disposition': `attachment; filename="${nombre}"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
};
