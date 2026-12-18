// Guarda el pedido que el cliente arma en la web (antes de abrir WhatsApp).
// Valida todo contra lo publicado: el navegador no puede poner precios ni productos inventados.
import type { APIRoute } from 'astro';
import { crearPedido } from '../../server/pedidos';
import { limitar, huellaIp } from '../../server/sesion';

const responde = (ok: boolean, error = '', status = ok ? 200 : 400) =>
  new Response(JSON.stringify(ok ? { ok } : { ok, error }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request, locals }) => {
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) return responde(false, 'Formato inválido.', 415);
  if (!limitar(`pedido:${huellaIp(locals.ip)}`, 15, 600)) return responde(false, 'Demasiados pedidos seguidos. Espera unos minutos.', 429);
  let datos: unknown;
  try {
    const txt = await request.text();
    if (txt.length > 16000) return responde(false, 'Pedido demasiado grande.', 413);
    datos = JSON.parse(txt);
  } catch {
    return responde(false, 'Formato inválido.');
  }
  const error = crearPedido(datos);
  return error ? responde(false, error) : responde(true);
};

export const GET: APIRoute = () => new Response(null, { status: 405, headers: { Allow: 'POST' } });
