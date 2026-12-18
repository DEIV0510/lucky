// Banners vigentes: activos y dentro de sus fechas (hora de Colombia).
import type { Sitio } from './tipos';

export const hoyColombia = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);

export function bannersActivos(s: Sitio, posicion: 'barra' | 'portada') {
  const hoy = hoyColombia();
  return s.banners.filter((b) => b.posicion === posicion && (!b.desde || b.desde <= hoy) && (!b.hasta || b.hasta >= hoy));
}
