// Datos publicados que la página trae embebidos (<script type="application/json" id="datos-tienda">).
// El navegador NO decide precios: el servidor vuelve a validar todo al guardar el pedido.
import type { DatosCliente } from '../lib/tipos';

export type ProductoC = DatosCliente['productos'][number];
export type VarianteC = ProductoC['variantes'][number];

let cache: DatosCliente | null = null;
export function datos(): DatosCliente {
  if (cache) return cache;
  try {
    cache = JSON.parse(document.getElementById('datos-tienda')?.textContent || '') as DatosCliente;
  } catch {
    cache = {
      v: 0,
      tienda: { nombre: '', whatsapp: '' },
      plantillas: { pedidoSaludo: '', pedidoCierre: '', consultaIntro: '', flotante: false, comprarAhora: false },
      productos: [],
    };
  }
  return cache;
}
export const productos = () => datos().productos;
