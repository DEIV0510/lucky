// Catálogo de consulta (ropa de mujer y prendas sueltas de hombre). Solo se usa al compilar:
// no entra al JavaScript del navegador. Datos y fotos: npm run catalogo.
// Solo los jeans llevan precio (PRECIO_JEAN en scripts/catalogo.config.mjs); lo demás y las tallas
// se consultan por WhatsApp.
import catalogo from '../data/catalogo.json';
import { TIENDA } from '../data/tienda';
import { precio as pesos } from '../data/productos';

export interface FotoCat {
  id: string;
  w: number;
  h: number;
  anchos: number[];
  webp: number;
}
export interface Prenda {
  codigo: string;
  linea: 'mujer' | 'hombre';
  slug: string;
  nombre: string;
  cats: string[];
  /** JPEG para la vista previa del enlace */
  og: string;
  fotos: FotoCat[];
  colores?: { nombre: string; desde: number; hasta: number }[];
  /** precio del jean, en pesos */
  precio?: number;
  /** la foto es un conjunto y el precio es solo del jean */
  soloJean?: boolean;
}
export interface Categoria {
  nombre: string;
  singular: string;
  intro: string;
}

export const prendas = catalogo.prendas as Prenda[];
export const categorias = catalogo.categorias as Record<string, Categoria>;
export const idsCategorias = Object.keys(categorias);

export const mujer = prendas.filter((p) => p.linea === 'mujer');
/** «$150.000» si hay jeans con precio (vacío si no) */
const jeanConPrecio = prendas.find((p) => p.precio && !p.soloJean)?.precio;
export const precioJean = jeanConPrecio ? pesos(jeanConPrecio) : '';
export const hombre = prendas.filter((p) => p.linea === 'hombre');

/** prendas de una categoría: primero las que la tienen como principal */
export function deCategoria(cat: string) {
  const lista = mujer.filter((p) => p.cats.includes(cat));
  return [...lista.filter((p) => p.cats[0] === cat), ...lista.filter((p) => p.cats[0] !== cat)];
}

export const urlPrenda = (p: Prenda) => `/prenda/${p.slug}/`;
export const urlCategoria = (cat: string) => `/mujer/${cat}/`;

const base = (f: FotoCat) => `/catalogo/${f.id}`;
export const srcsetCat = (f: FotoCat, fmt: 'avif' | 'webp') =>
  fmt === 'avif' ? f.anchos.map((a) => `${base(f)}-${a}.avif ${a}w`).join(', ') : `${base(f)}-${f.webp}.webp ${f.webp}w`;
export const srcCat = (f: FotoCat) => `${base(f)}-${f.webp}.webp`;
/** alto proporcional al ancho servido (para width/height del <img>) */
export const medidasCat = (f: FotoCat) => ({ w: f.webp, h: Math.round((f.h * f.webp) / f.w) });
/** foto muy angosta (vistas separadas de un collage): en tarjeta se muestra entera */
export const angosta = (f: FotoCat) => f.w / f.h < 0.5;

/** texto del precio en tarjetas y fichas */
export const textoPrecio = (p: Prenda) =>
  p.precio ? `${p.soloJean ? 'Jean ' : ''}${pesos(p.precio)}` : 'Precio por WhatsApp';

/** mensaje de WhatsApp listo para preguntar tallas (y el precio de lo que no lo tiene) */
export function consulta(p: Prenda, url: string, color?: string) {
  if (!TIENDA.whatsapp) return '';
  const cual = `${p.nombre}${color ? `, color ${color.toLowerCase()}` : ''}`;
  const pregunta = !p.precio
    ? '¿Qué precio y tallas tiene?'
    : p.soloJean
      ? `El jean está en ${pesos(p.precio)}. ¿Qué precio tiene lo demás y qué tallas hay?`
      : '¿Qué tallas tienen?';
  const texto = `Hola, quiero preguntar por: ${cual} (código ${p.codigo}${p.precio && !p.soloJean ? `, ${pesos(p.precio)}` : ''}). ${pregunta} ${url}`;
  return `https://wa.me/${TIENDA.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
}
