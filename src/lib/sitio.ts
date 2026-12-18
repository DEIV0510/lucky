// Funciones puras sobre los datos publicados. Sirven igual en el servidor (Astro) y en el navegador.
import type { Foto, Producto, Variante, Prenda, Sitio, Tienda, Vista } from './tipos';

export const precio = (n: number) => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// ─── fotos ───
export const srcset = (f: Foto, ext: 'avif' | 'webp') => f[ext].map((a) => `${f.base}-${a}.${ext} ${a}w`).join(', ');
export function src(f: Foto, ancho?: number) {
  const a = ancho && f.webp.includes(ancho) ? ancho : (f.webp.find((x) => ancho && x >= ancho) ?? f.webp.at(-1));
  return `${f.base}-${a}.webp`;
}
/** alto proporcional al ancho mayor servido en WebP (para width/height del <img>) */
export const medidas = (f: Foto) => {
  const w = f.webp.at(-1) ?? f.w;
  return { w, h: Math.round((f.h * w) / f.w) };
};
/** foto muy angosta (vistas separadas de un collage): en tarjeta se muestra entera */
export const angosta = (f: Foto) => f.w / f.h < 0.5;

export const ORDEN_VISTAS: Vista[] = ['frente', 'espalda', 'lado', 'detalle'];
/** vistas secundarias de una variante, en el orden de la galería (sin el frente) */
export const vistasExtra = (v: Variante) => (['espalda', 'lado', 'detalle'] as const).filter((x) => v.vistas[x]);
export const nombreVista: Record<Vista, string> = {
  frente: 'vista frontal',
  espalda: 'vista de espalda',
  lado: 'vista de lado',
  detalle: 'otra vista',
};
/** primera foto de una variante (el frente o la que haya) */
export const fotoPrincipal = (v: Pick<Variante, 'vistas'>) => v.vistas.frente ?? ORDEN_VISTAS.map((x) => v.vistas[x]).find(Boolean)!;

// ─── productos con pedido ───
export const urlProducto = (p: { slug: string; variantes: { color: string }[] }, v?: { color: string }) =>
  `/coleccion/${p.slug}/${v && v.color !== p.variantes[0]?.color ? `?color=${encodeURIComponent(v.color)}` : ''}`;

export function resumenPrecios(productos: Producto[]) {
  const precios = productos.map((p) => p.precio);
  if (!precios.length) return { unico: false, min: 0, max: 0, rango: '' };
  const unico = new Set(precios).size === 1;
  const min = Math.min(...precios);
  return { unico, min, max: Math.max(...precios), rango: `${unico ? 'a' : 'desde'} ${precio(min)}` };
}
export const totalTonos = (productos: Producto[]) => productos.reduce((n, p) => n + p.variantes.length, 0);
export const rangoTallas = (p: Producto) => (p.tallas.length > 1 ? `${p.tallas[0]}–${p.tallas.at(-1)}` : (p.tallas[0] ?? ''));

// ─── catálogo de consulta ───
export const urlPrenda = (p: Pick<Prenda, 'slug'>) => `/prenda/${p.slug}/`;
export const urlCategoria = (cat: string) => `/mujer/${cat}/`;
export const deLinea = (s: Sitio, linea: 'mujer' | 'hombre') => s.prendas.filter((p) => p.linea === linea);
export const categoria = (s: Sitio, id: string) => s.categorias.find((c) => c.id === id);
/** prendas de mujer de una categoría: primero las que la tienen como principal */
export function deCategoria(s: Sitio, cat: string) {
  const lista = s.prendas.filter((p) => p.linea === 'mujer' && p.cats.includes(cat));
  return [...lista.filter((p) => p.cats[0] === cat), ...lista.filter((p) => p.cats[0] !== cat)];
}
/** «$150.000» si hay jeans de consulta con precio propio (vacío si no) */
export function precioJean(s: Sitio) {
  const p = s.prendas.find((x) => x.precio && !x.soloJean)?.precio;
  return p ? precio(p) : '';
}
export const textoPrecio = (p: Prenda) => (p.precio ? `${p.soloJean ? 'Jean ' : ''}${precio(p.precio)}` : 'Precio por WhatsApp');

// ─── tienda ───
const digitos = (s: string) => s.replace(/\D/g, '');
export function enlaces(t: Tienda) {
  const destino = encodeURIComponent(t.mapa.nombre || `${t.direccion.calle}, ${t.direccion.ciudad}, ${t.direccion.departamento}`);
  const lugar = t.mapa.placeId ? `&destination_place_id=${encodeURIComponent(t.mapa.placeId)}` : '';
  const lugarQ = t.mapa.placeId ? `&query_place_id=${encodeURIComponent(t.mapa.placeId)}` : '';
  return {
    whatsapp: t.whatsapp ? `https://wa.me/${digitos(t.whatsapp)}` : '',
    instagram: t.instagram ? `https://www.instagram.com/${t.instagram.replace(/^@/, '')}/` : '',
    tiktok: t.tiktok ? `https://www.tiktok.com/@${t.tiktok.replace(/^@/, '')}` : '',
    facebook: t.facebook,
    correo: t.correo ? `mailto:${t.correo}` : '',
    telefono: t.telefono ? `tel:+${digitos(t.telefono)}` : '',
    comoLlegar: `https://www.google.com/maps/dir/?api=1&destination=${destino}${lugar}`,
    mapa: `https://www.google.com/maps/search/?api=1&query=${destino}${lugarQ}`,
  };
}
export function redes(t: Tienda) {
  const e = enlaces(t);
  return [
    { nombre: 'Instagram', href: e.instagram },
    { nombre: 'TikTok', href: e.tiktok },
    { nombre: 'Facebook', href: e.facebook },
  ].filter((r) => r.href);
}
export const urlWhatsApp = (numero: string, texto: string) => `https://wa.me/${digitos(numero)}?text=${encodeURIComponent(texto)}`;

/** reemplaza {clave} por su valor (las claves que no existen quedan igual) */
export const plantilla = (t: string, datos: Record<string, string>) => t.replace(/\{(\w+)\}/g, (m, k) => (k in datos ? datos[k] : m));

/** mensaje de WhatsApp para preguntar por una prenda de consulta */
export function consulta(s: Sitio, p: Prenda, url: string, color?: string) {
  if (!s.tienda.whatsapp) return '';
  const cual = `${p.nombre}${color ? `, color ${color.toLowerCase()}` : ''}`;
  const pregunta = !p.precio
    ? '¿Qué precio y tallas tiene?'
    : p.soloJean
      ? `El jean está en ${precio(p.precio)}. ¿Qué precio tiene lo demás y qué tallas hay?`
      : '¿Qué tallas tienen?';
  const intro = s.plantillas.consultaIntro || 'Hola, quiero preguntar por:';
  const texto = `${intro} ${cual} (código ${p.codigo}${p.precio && !p.soloJean ? `, ${precio(p.precio)}` : ''}). ${pregunta} ${url}`;
  return urlWhatsApp(s.tienda.whatsapp, texto);
}

/** JSON seguro dentro de <script type="application/json"> */
export const jsonEmbebido = (x: unknown) =>
  JSON.stringify(x).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
