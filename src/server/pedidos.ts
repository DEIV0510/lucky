// Pedidos que arma el cliente en la web antes de abrir WhatsApp, e inventario.
// Precios y existencias SIEMPRE salen del servidor: lo que mande el navegador solo dice qué eligió.
import { uno, todos, correr, tx, ahora } from './db';
import { publicado, tocarStock } from './sitio';
import { registrar } from './auditoria';
import { ajuste } from './ajustes';

export const ESTADOS = { nuevo: 'Nuevo', confirmado: 'Confirmado', entregado: 'Entregado', cancelado: 'Cancelado' } as const;
export type EstadoPedido = keyof typeof ESTADOS;
export const CODIGO_PEDIDO = /^[A-HJ-NP-Z2-9]{6}$/;
const MAX_Q = 20;
const MAX_LINEAS = 30;

export interface LineaPedido {
  producto_id: number;
  variante_id: number;
  slug: string;
  nombre: string;
  ref: string;
  color: string;
  talla: string;
  q: number;
  precio: number;
  subtotal: number;
  /** unidades que se descontaron del inventario (para reponer solo eso al cancelar) */
  descontado?: boolean | number;
}

const limpiaNombre = (s: string) =>
  String(s)
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁯﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
const nombreValido = (s: string) => /^\p{L}[\p{L}\p{M} .'’-]{1,59}$/u.test(s);

/** Valida y guarda un pedido. Devuelve un error legible o '' si quedó guardado. */
export function crearPedido(datos: unknown): string {
  if (!ajuste('config').guardarPedidos) return '';
  if (!datos || typeof datos !== 'object') return 'Pedido inválido.';
  const d = datos as Record<string, unknown>;
  const codigo = String(d.codigo ?? '');
  if (!CODIGO_PEDIDO.test(codigo)) return 'Código inválido.';
  const cliente = limpiaNombre(String(d.nombre ?? ''));
  if (!nombreValido(cliente)) return 'Nombre inválido.';
  if (!Array.isArray(d.lineas) || !d.lineas.length || d.lineas.length > MAX_LINEAS) return 'Pedido vacío o demasiado largo.';

  const s = publicado();
  const lineas: LineaPedido[] = [];
  for (const x of d.lineas as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object') return 'Línea inválida.';
    const p = s.productos.find((p) => p.slug === x.slug);
    const v = p?.variantes.find((v) => v.color === x.color);
    const talla = String(x.talla ?? '');
    const q = Math.floor(Number(x.q));
    if (!p || !v) return 'Uno de los productos ya no está disponible.';
    if (!p.tallas.includes(talla)) return 'Talla inválida.';
    if (v.agotadas?.includes(talla)) return `${p.nombre} ${v.nombre} talla ${talla} está agotado.`;
    if (!(q >= 1 && q <= MAX_Q)) return 'Cantidad inválida.';
    lineas.push({ producto_id: p.id, variante_id: v.id, slug: p.slug, nombre: p.nombre, ref: p.ref, color: v.nombre, talla, q, precio: p.precio, subtotal: p.precio * q });
  }
  const total = lineas.reduce((n, l) => n + l.subtotal, 0);
  const t = ahora();
  // el mismo código dos veces (doble toque) no crea dos pedidos
  correr(
    'INSERT OR IGNORE INTO pedidos (codigo, fecha, cliente, lineas, total, actualizado) VALUES (?, ?, ?, ?, ?, ?)',
    codigo,
    t,
    cliente,
    JSON.stringify(lineas),
    total,
    t,
  );
  return '';
}

export const lineasDe = (p: Record<string, any>) => {
  try {
    return JSON.parse(p.lineas) as LineaPedido[];
  } catch {
    return [];
  }
};

function mover(varianteId: number, talla: string, cambio: number, motivo: string, adminId: number | null, pedidoId: number | null) {
  const v = uno('SELECT v.id, v.nombre, p.id AS pid, p.nombre AS pnombre, p.ref, p.controlar_stock FROM variantes v JOIN productos p ON p.id = v.producto_id WHERE v.id = ?', varianteId);
  if (!v || !v.controlar_stock) return null;
  const antes = Number(uno('SELECT cantidad FROM existencias WHERE variante_id = ? AND talla = ?', varianteId, talla)?.cantidad ?? 0);
  const queda = Math.max(0, antes + cambio);
  correr(
    'INSERT INTO existencias (variante_id, talla, cantidad) VALUES (?, ?, ?) ON CONFLICT(variante_id, talla) DO UPDATE SET cantidad = excluded.cantidad',
    varianteId,
    talla,
    queda,
  );
  correr(
    'INSERT INTO movimientos (fecha, producto_id, variante_id, descripcion, talla, cambio, queda, motivo, pedido_id, admin_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ahora(),
    v.pid,
    varianteId,
    `${v.pnombre} ${v.ref} · ${v.nombre || 'Único'}`,
    talla,
    queda - antes,
    queda,
    motivo.slice(0, 120),
    pedidoId,
    adminId,
  );
  return { antes, queda };
}

/** Cambia el estado de un pedido. Confirmar o entregar descuenta inventario; cancelar lo repone. */
export function cambiarEstado(id: number, estado: EstadoPedido, nota: string, adminId: number) {
  if (!(estado in ESTADOS)) throw new Error('Estado inválido.');
  tx(() => {
    const p = uno('SELECT * FROM pedidos WHERE id = ?', id);
    if (!p) throw new Error('Ese pedido no existe.');
    const descuenta = estado === 'confirmado' || estado === 'entregado';
    let descontado = p.descontado as number;
    const lineas = lineasDe(p);
    if (descuenta && !descontado) {
      for (const l of lineas) {
        const r = mover(l.variante_id, l.talla, -l.q, `Pedido ${p.codigo}`, adminId, id);
        l.descontado = r ? r.antes - r.queda : 0;
      }
      descontado = 1;
    } else if (!descuenta && descontado) {
      for (const l of lineas) {
        const n = typeof l.descontado === 'number' ? l.descontado : l.descontado ? l.q : 0;
        if (n > 0) mover(l.variante_id, l.talla, n, `Pedido ${p.codigo} (${ESTADOS[estado].toLowerCase()})`, adminId, id);
        l.descontado = 0;
      }
      descontado = 0;
    }
    correr('UPDATE pedidos SET estado = ?, nota = ?, descontado = ?, lineas = ?, actualizado = ? WHERE id = ?', estado, nota.slice(0, 500), descontado, JSON.stringify(lineas), ahora(), id);
    registrar(adminId, 'pedido', 'pedido', String(id), `Pedido ${p.codigo}: ${ESTADOS[p.estado as EstadoPedido]} → ${ESTADOS[estado]}`);
  });
  tocarStock();
}

/** Fija la cantidad de una talla (entrada de mercancía, venta en tienda, conteo…). */
export function fijarExistencia(varianteId: number, talla: string, cantidad: number, motivo: string, adminId: number) {
  const r = tx(() => {
    const antes = Number(uno('SELECT cantidad FROM existencias WHERE variante_id = ? AND talla = ?', varianteId, talla)?.cantidad ?? 0);
    if (antes === cantidad) return null;
    return mover(varianteId, talla, cantidad - antes, motivo || 'Ajuste', adminId, null);
  });
  tocarStock();
  return r;
}

export function controlarStock(productoId: number, activo: boolean, adminId: number) {
  tx(() => {
    const p = uno('SELECT nombre, ref, controlar_stock FROM productos WHERE id = ?', productoId);
    if (!p) throw new Error('Ese producto no existe.');
    correr('UPDATE productos SET controlar_stock = ? WHERE id = ?', activo ? 1 : 0, productoId);
    registrar(adminId, 'inventario', 'producto', String(productoId), `${activo ? 'Activó' : 'Quitó'} el control de inventario de ${p.nombre} ${p.ref}`);
  });
  tocarStock();
}

export const resumenPedidos = () =>
  Object.fromEntries(todos('SELECT estado, COUNT(*) AS n FROM pedidos GROUP BY estado').map((r) => [r.estado, r.n])) as Partial<Record<EstadoPedido, number>>;
