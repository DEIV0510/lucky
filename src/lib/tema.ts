// CSS que depende de los datos: colores del tema, fuente, muestras de color y nombres de transición.
// Solo admite colores #rrggbb: nada de texto libre dentro del CSS.
import type { Sitio } from './tipos';

const HEX = /^#[0-9a-f]{6}$/i;
const VAR = /^[a-z0-9-]{1,20}$/;
export const FUENTES = {
  archivo: { nombre: 'Archivo (la de la marca)', css: '' },
  sistema: { nombre: 'Del sistema (más liviana)', css: 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
} as const;

export function estiloTema(s: Sitio) {
  const vars = Object.entries(s.tema.colores ?? {})
    .filter(([k, v]) => VAR.test(k) && HEX.test(v))
    .map(([k, v]) => `--${k}:${v}`);
  if (s.tema.fuente === 'sistema') vars.push(`--font:${FUENTES.sistema.css}`);
  let css = vars.length ? `:root{${vars.join(';')}}` : '';
  for (const p of s.productos) {
    css += `.vt-p${p.id}{view-transition-name:p-${p.id}}`;
    for (const v of p.variantes) if (HEX.test(v.swatch)) css += `.c-v${v.id}{--c:${v.swatch}}`;
  }
  return css;
}
