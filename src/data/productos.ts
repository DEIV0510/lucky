// ─────────────────────────────────────────────────────────────────────────────
//  CATÁLOGO
//  Para sumar un producto: agregar sus fichas en scripts/imagenes.config.mjs,
//  correr `npm run images` y añadir aquí una entrada con sus variantes.
//  `foto` es el id de la ficha (mismo nombre que en imagenes.config.mjs).
//  Precios en pesos colombianos, sin puntos. No se publican existencias:
//  la disponibilidad de cada talla se confirma por WhatsApp.
// ─────────────────────────────────────────────────────────────────────────────
import imagenes from './imagenes.json';

export type Vista = 'frente' | 'espalda' | 'lado' | 'detalle';

export interface Variante {
  /** id en la URL: ?color=negro */
  color: string;
  nombre: string;
  /** id de la foto en imagenes.json */
  foto: keyof typeof imagenes.productos;
}

export interface Producto {
  slug: string;
  nombre: string;
  fit: string;
  ref: string;
  precio: number;
  tallas: number[];
  resumen: string;
  variantes: Variante[];
}

export const productos: Producto[] = [
  {
    slug: 'relax-fit-tiktok-liso-063',
    nombre: 'Relax Fit TikTok Liso',
    fit: 'Relax Fit',
    ref: '063',
    precio: 150000,
    tallas: [28, 30, 32, 34, 36],
    resumen: 'Corte relajado de pierna recta y cinco bolsillos. Liso: sin rotos ni desgastes.',
    variantes: [
      { color: 'gris-oscuro', nombre: 'Gris oscuro', foto: '063-gris-oscuro' },
      { color: 'negro', nombre: 'Negro', foto: '063-negro' },
      { color: 'gris-claro', nombre: 'Gris claro', foto: '063-gris-claro' },
    ],
  },
  {
    slug: 'relax-fit-tiktok-con-rotos-074',
    nombre: 'Relax Fit TikTok con Rotos',
    fit: 'Relax Fit',
    ref: '074',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'El mismo corte relajado de pierna recta, con rotos en muslos y rodillas.',
    variantes: [
      { color: 'negro', nombre: 'Negro', foto: '074-negro' },
      { color: 'gris-oscuro', nombre: 'Gris oscuro', foto: '074-gris-oscuro' },
      { color: 'gris-claro', nombre: 'Gris claro', foto: '074-gris-claro' },
    ],
  },
  {
    slug: 'baggy-extra-cargo-069',
    nombre: 'Baggy Extra Cargo',
    fit: 'Baggy Cargo',
    ref: '069',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna amplia con bolsillos cargo a los lados.',
    variantes: [
      { color: 'negro', nombre: 'Negro', foto: '069-negro' },
      { color: 'gris', nombre: 'Gris', foto: '069-gris' },
    ],
  },
  {
    slug: 'baggy-extra-cargo-070',
    nombre: 'Baggy Extra Cargo',
    fit: 'Baggy Cargo',
    ref: '070',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna amplia con bolsillos cargo a los lados.',
    variantes: [
      { color: 'hielo', nombre: 'Hielo', foto: '070-hielo' },
      { color: 'dirty', nombre: 'Dirty', foto: '070-dirty' },
    ],
  },
  {
    slug: 'skate-fit-072',
    nombre: 'Skate Fit',
    fit: 'Skate Fit',
    ref: '072',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna ancha y recta de cinco bolsillos, en denim de tono parejo.',
    variantes: [
      { color: 'stone', nombre: 'Stone', foto: '072-stone' },
      { color: 'azul-industrial', nombre: 'Azul industrial', foto: '072-azul-industrial' },
    ],
  },
  {
    slug: 'skate-fit-073',
    nombre: 'Skate Fit',
    fit: 'Skate Fit',
    ref: '073',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna ancha y recta con desgaste y rotos deshilachados.',
    variantes: [
      { color: 'cafe', nombre: 'Café', foto: '073-cafe' },
      { color: 'oxidado', nombre: 'Oxidado', foto: '073-oxidado' },
    ],
  },
  {
    slug: 'skate-fit-jacquard-083',
    nombre: 'Skate Fit Jacquard',
    fit: 'Skate Fit',
    ref: '083',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna ancha y recta en denim jacquard de tono verde.',
    variantes: [{ color: 'verde', nombre: 'Verde', foto: '083-verde' }],
  },
  {
    slug: 'super-baggy-doha-084',
    nombre: 'Super Baggy Doha',
    fit: 'Super Baggy',
    ref: '084',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna extra amplia en denim azul a rayas.',
    variantes: [{ color: 'azul', nombre: 'Azul', foto: '084-azul' }],
  },
  {
    slug: 'skate-fit-tipo-cargo-024',
    nombre: 'Skate Fit tipo Cargo',
    fit: 'Skate Fit',
    ref: '024',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna ancha con bolsillos cargo y costuras a la altura de la rodilla.',
    variantes: [{ color: 'oxidado', nombre: 'Oxidado', foto: '024-oxidado' }],
  },
  {
    slug: 'relax-fit-tiktok-liso-075',
    nombre: 'Relax Fit TikTok Liso',
    fit: 'Relax Fit',
    ref: '075',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Corte relajado de pierna recta y cinco bolsillos, en denim hielo.',
    variantes: [{ color: 'hielo', nombre: 'Hielo', foto: '075-hielo' }],
  },
  {
    slug: 'trendy-fit-desflecado-064',
    nombre: 'Trendy Fit Desflecado',
    fit: 'Trendy Fit',
    ref: '064',
    precio: 150000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna amplia con franjas deshilachadas de arriba abajo.',
    variantes: [
      { color: 'hielo', nombre: 'Hielo', foto: '064-hielo' },
      { color: 'stone', nombre: 'Stone', foto: '064-stone' },
    ],
  },
];

export const precio = (n: number) => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** «a $150.000» si todas las referencias valen lo mismo; si no, «desde $X» */
const precios = productos.map((p) => p.precio);
export const precioUnico = new Set(precios).size === 1;
export const precioMin = Math.min(...precios);
export const rangoPrecio = `${precioUnico ? 'a' : 'desde'} ${precio(precioMin)}`;

export const urlProducto = (p: Producto, v?: Variante) =>
  `/coleccion/${p.slug}/${v && v !== p.variantes[0] ? `?color=${v.color}` : ''}`;

export const swatch = (v: Variante) => imagenes.productos[v.foto].swatch;

export const totalTonos = productos.reduce((n, p) => n + p.variantes.length, 0);
