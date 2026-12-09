// Catálogo de consulta (ropa de mujer y prendas sueltas de hombre). Solo se usa al compilar:
// no entra al JavaScript del navegador. Datos y fotos: npm run catalogo.
// Estas prendas no tienen precio ni tallas publicados: se consultan por WhatsApp.
import catalogo from '../data/catalogo.json';
import { TIENDA } from '../data/tienda';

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

/** mensaje de WhatsApp listo para preguntar precio y tallas */
export function consulta(p: Prenda, url: string, color?: string) {
  if (!TIENDA.whatsapp) return '';
  const texto = `Hola, quiero preguntar por: ${p.nombre}${color ? `, color ${color.toLowerCase()}` : ''} (código ${p.codigo}). ¿Qué precio y tallas tiene? ${url}`;
  return `https://wa.me/${TIENDA.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
}
