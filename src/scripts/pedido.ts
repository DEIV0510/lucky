// Estado del pedido (carrito). Vive en localStorage y se valida SIEMPRE contra el
// catálogo al leerlo: si alguien edita el almacenamiento, lo que no exista se descarta.
import { productos, precio, type Producto, type Variante } from '../data/productos';
import { TIENDA } from '../data/tienda';

export interface Linea {
  slug: string;
  color: string;
  talla: number;
  q: number;
}
export interface Detalle extends Linea {
  p: Producto;
  v: Variante;
  subtotal: number;
}

const CLAVE = 'lucky-pedido-v1';
const CLAVE_NOMBRE = 'lucky-nombre';
export const MAX_Q = 20;
const MAX_LINEAS = 30;

const subs = new Set<() => void>();
let lineas: Linea[] = leer();

function valida(x: unknown): Linea | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const p = productos.find((p) => p.slug === o.slug);
  if (!p) return null;
  const v = p.variantes.find((v) => v.color === o.color);
  if (!v) return null;
  const talla = Number(o.talla);
  if (!p.tallas.includes(talla)) return null;
  const q = Math.min(MAX_Q, Math.max(1, Math.floor(Number(o.q)) || 1));
  return { slug: p.slug, color: v.color, talla, q };
}

function leer(): Linea[] {
  try {
    const raw = localStorage.getItem(CLAVE);
    if (!raw || raw.length > 8000) return [];
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, MAX_LINEAS).map(valida).filter((l): l is Linea => l !== null);
  } catch {
    return [];
  }
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lineas));
  } catch {
    /* modo privado o almacenamiento lleno: el pedido sigue en memoria */
  }
  avisar();
}
const avisar = () => subs.forEach((f) => f());

// otra pestaña cambió el pedido
addEventListener('storage', (e) => {
  if (e.key === CLAVE) {
    lineas = leer();
    avisar();
  }
});

export const pedido = {
  detalle(): Detalle[] {
    return lineas.map((l) => {
      const p = productos.find((x) => x.slug === l.slug)!;
      const v = p.variantes.find((x) => x.color === l.color)!;
      return { ...l, p, v, subtotal: p.precio * l.q };
    });
  },
  agregar(slug: string, color: string, talla: number, q = 1) {
    const nueva = valida({ slug, color, talla, q });
    if (!nueva) return false;
    const ya = lineas.find((l) => l.slug === slug && l.color === color && l.talla === nueva.talla);
    if (ya) ya.q = Math.min(MAX_Q, ya.q + nueva.q);
    else if (lineas.length < MAX_LINEAS) lineas.push(nueva);
    else return false;
    guardar();
    return true;
  },
  cantidad(i: number, q: number) {
    if (!lineas[i]) return;
    lineas[i].q = Math.min(MAX_Q, Math.max(1, Math.floor(q)));
    guardar();
  },
  quitar(i: number) {
    lineas.splice(i, 1);
    guardar();
  },
  vaciar() {
    lineas = [];
    guardar();
  },
  unidades: () => lineas.reduce((n, l) => n + l.q, 0),
  total() {
    return this.detalle().reduce((n, d) => n + d.subtotal, 0);
  },
  suscribir(f: () => void) {
    subs.add(f);
    return () => subs.delete(f);
  },
};

// ─── nombre del cliente ───
export function limpiaNombre(s: string) {
  return s
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁯﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}
export const nombreValido = (s: string) => /^\p{L}[\p{L}\p{M} .'’-]{1,59}$/u.test(s);

export const nombreGuardado = () => {
  try {
    return limpiaNombre(localStorage.getItem(CLAVE_NOMBRE) || '');
  } catch {
    return '';
  }
};
export const guardaNombre = (s: string) => {
  try {
    localStorage.setItem(CLAVE_NOMBRE, s);
  } catch {
    /* sin almacenamiento */
  }
};

// ─── mensaje de WhatsApp ───
export function mensaje(nombre: string) {
  const L: string[] = [`Hola ${TIENDA.nombre}, quiero hacer este pedido:`, '', `Cliente: ${nombre}`, ''];
  pedido.detalle().forEach((d, i) => {
    L.push(`${i + 1}. ${d.p.nombre}`);
    L.push(`   Referencia: ${d.p.ref}`);
    L.push(`   Color: ${d.v.nombre} | Talla: ${d.talla} | Cantidad: ${d.q}`);
    L.push(`   Precio unitario: ${precio(d.p.precio)} | Subtotal: ${precio(d.subtotal)}`);
    L.push('');
  });
  L.push(`TOTAL: ${precio(pedido.total())}`, '', '¿Me confirman disponibilidad, por favor?');
  return L.join('\n');
}

export function urlWhatsApp(texto: string) {
  const num = TIENDA.whatsapp.replace(/\D/g, '');
  return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`;
}
