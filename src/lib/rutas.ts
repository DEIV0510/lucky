// Qué página de la tienda corresponde a una dirección (la tienda publicada y la vista previa usan lo mismo).
import type { Sitio } from './tipos';
import { deCategoria } from './sitio';

export type Vista = 'inicio' | 'hombre' | 'mujer' | 'categoria' | 'prenda' | 'coleccion' | 'pagina' | '';

export function resolverRuta(s: Sitio, ruta: string): { vista: Vista; arg: string } {
  const [a, b, sobra] = ruta.split('/').filter(Boolean);
  if (!a) return { vista: 'inicio', arg: '' };
  if (sobra !== undefined) return { vista: '', arg: '' };
  if (a === 'hombre' && !b) return { vista: 'hombre', arg: '' };
  if (a === 'mujer' && !b) return { vista: 'mujer', arg: '' };
  if (a === 'mujer' && b && s.categorias.some((c) => c.id === b) && deCategoria(s, b).length) return { vista: 'categoria', arg: b };
  if (a === 'prenda' && b && s.prendas.some((p) => p.slug === b)) return { vista: 'prenda', arg: b };
  if (a === 'coleccion' && b && s.productos.some((p) => p.slug === b)) return { vista: 'coleccion', arg: b };
  if (!b && s.paginas.some((p) => p.slug === a)) return { vista: 'pagina', arg: a };
  return { vista: '', arg: '' };
}
