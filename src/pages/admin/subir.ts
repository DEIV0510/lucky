// Sube UNA foto y devuelve su id (JSON). El panel achica las fotos en el navegador y las manda de a una:
// en Vercel cada envío puede pesar como mucho 4,5 MB. El servidor igual revisa el contenido real y la
// vuelve a generar (src/server/fotos.ts). Sesión y token CSRF: los exige el middleware.
import type { APIRoute } from 'astro';
import { Datos, mensajeError } from '../../server/panel';
import { subir } from '../../server/fotos';

export const prerender = false;

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request, locals }) => {
  const admin = locals.admin!;
  let d: Datos;
  try {
    d = await Datos.de(request);
  } catch {
    return json({ ok: false, error: 'Envío inválido.' }, 400);
  }
  const a = d.archivo('archivo');
  if (!a) return json({ ok: false, error: 'No llegó ninguna foto.' }, 400);
  try {
    return json({ ok: true, id: await subir(a, admin.id, 'foto', '') });
  } catch (e) {
    return json({ ok: false, error: mensajeError(e) }, 400);
  }
};

export const GET: APIRoute = ({ redirect }) => redirect('/admin/imagenes/', 303);
