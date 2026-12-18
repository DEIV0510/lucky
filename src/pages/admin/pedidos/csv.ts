// Descarga de pedidos en CSV (para Excel). Solo con sesión del panel (lo exige el middleware).
import type { APIRoute } from 'astro';
import { todos } from '../../../server/db';
import { ESTADOS, lineasDe, type EstadoPedido } from '../../../server/pedidos';
import { registrar } from '../../../server/auditoria';

// evita fórmulas en Excel (=, +, -, @) y escapa comillas
const celda = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

export const GET: APIRoute = ({ url, locals }) => {
  const estado = url.searchParams.get('estado') || '';
  const where: string[] = [];
  const params: string[] = [];
  if (estado in ESTADOS) (where.push('estado = ?'), params.push(estado));
  const desde = url.searchParams.get('desde') || '';
  const hasta = url.searchParams.get('hasta') || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(desde)) (where.push('fecha >= ?'), params.push(new Date(`${desde}T00:00:00-05:00`).toISOString()));
  if (/^\d{4}-\d{2}-\d{2}$/.test(hasta)) (where.push('fecha < ?'), params.push(new Date(Date.parse(`${hasta}T00:00:00-05:00`) + 864e5).toISOString()));
  const filas = todos(`SELECT * FROM pedidos ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 20000`, ...params);
  const out = [['Código', 'Fecha', 'Cliente', 'Estado', 'Producto', 'Referencia', 'Color', 'Talla', 'Cantidad', 'Precio', 'Subtotal', 'Total del pedido', 'Nota'].map(celda).join(';')];
  for (const p of filas) {
    const fecha = new Date(p.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' });
    for (const l of lineasDe(p))
      out.push([p.codigo, fecha, p.cliente, ESTADOS[p.estado as EstadoPedido], l.nombre, l.ref, l.color, l.talla, l.q, l.precio, l.subtotal, p.total, p.nota].map(celda).join(';'));
  }
  registrar(locals.admin!.id, 'exportar', 'pedido', '', `Descargó ${filas.length} pedidos en CSV`);
  const hoy = new Date().toISOString().slice(0, 10);
  return new Response('﻿' + out.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="pedidos-lucky-${hoy}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
};
