// Estado del pedido (carrito). Vive en localStorage y se valida SIEMPRE contra el catálogo
// publicado al leerlo: si alguien edita el almacenamiento, lo que no exista se descarta.
// El total que se muestra sale del catálogo, y el servidor vuelve a calcularlo al guardar el pedido.
import { precio, plantilla, urlWhatsApp as enlaceWa } from '../lib/sitio';
import { datos, productos, type ProductoC, type VarianteC } from './datos';

export interface Linea {
  slug: string;
  color: string;
  talla: string;
  q: number;
}
export interface Detalle extends Linea {
  p: ProductoC;
  v: VarianteC;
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
  const p = productos().find((p) => p.slug === o.slug);
  if (!p) return null;
  const v = p.variantes.find((v) => v.color === o.color);
  if (!v) return null;
  const talla = String(o.talla ?? '');
  if (!p.tallas.includes(talla) || v.agotadas?.includes(talla)) return null;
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
      const p = productos().find((x) => x.slug === l.slug)!;
      const v = p.variantes.find((x) => x.color === l.color)!;
      return { ...l, p, v, subtotal: p.precio * l.q };
    });
  },
  agregar(slug: string, color: string, talla: string, q = 1) {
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

// ─── código del pedido (va en el mensaje y en el panel) ───
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function nuevoCodigo() {
  const r = new Uint8Array(6);
  crypto.getRandomValues(r);
  return [...r].map((n) => LETRAS[n % LETRAS.length]).join('');
}

// ─── mensaje de WhatsApp ───
export function mensaje(nombre: string, codigo: string) {
  const d = datos();
  const saludo = plantilla(d.plantillas.pedidoSaludo || 'Hola {tienda}, quiero hacer este pedido:', { tienda: d.tienda.nombre, cliente: nombre });
  const L: string[] = [saludo, '', `Pedido: ${codigo}`, `Cliente: ${nombre}`, ''];
  pedido.detalle().forEach((x, i) => {
    L.push(`${i + 1}. ${x.p.nombre}`);
    L.push(`   Referencia: ${x.p.ref}`);
    L.push(`   Color: ${x.v.nombre} | Talla: ${x.talla} | Cantidad: ${x.q}`);
    L.push(`   Precio unitario: ${precio(x.p.precio)} | Subtotal: ${precio(x.subtotal)}`);
    L.push('');
  });
  L.push(`TOTAL: ${precio(pedido.total())}`);
  const cierre = plantilla(d.plantillas.pedidoCierre || '', { tienda: d.tienda.nombre, cliente: nombre });
  if (cierre) L.push('', cierre);
  return L.join('\n');
}

export const urlWhatsApp = (texto: string) => enlaceWa(datos().tienda.whatsapp, texto);

/** Guarda el pedido en la tienda (sin esperar: WhatsApp se abre igual aunque falle la red). */
export function registrar(nombre: string, codigo: string) {
  try {
    fetch('/api/pedido/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo, nombre, lineas }),
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => {});
  } catch {
    /* sin red: el pedido sigue en el mensaje de WhatsApp */
  }
}
