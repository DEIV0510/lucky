// Inventario del material original (carpeta LUCKY → _material/).
// Cada foto de WhatsApp es una ficha del catálogo del proveedor:
//   - panel grande a la derecha = vista frontal (la de mejor resolución)
//   - tres paneles chicos a la izquierda, de arriba abajo, en el orden de `paneles`
// Del panel grande se descarta el logo del proveedor y el recuadro de texto;
// de los chicos se usan solo espalda y lado (el frente chico repite la foto grande).
//
// Fichas «con modelo» (modo: 'modelo'): el panel grande trae encima una burbuja con
// miniaturas que tapa el jean, así que NO se usa; las tres fotos salen de los paneles chicos,
// enteras (sin recortar a la persona), en el orden de `paneles`.
//
// Las fichas de dic/ son las del envío del 7-dic-2026 (más resolución que las del 29-nov).
// dic/NNN.jpg es la copia numerada; el nombre original de WhatsApp está en _material/dic/mapa.json.
export const MATERIAL = '_material';

export const fichas = [
  // Relax Fit TikTok Liso 063
  { archivo: 'dic/022.jpg', id: '063-gris-oscuro', pagina: 2, paneles: ['frente', 'espalda', 'lado'] },
  { archivo: 'dic/021.jpg', id: '063-negro', pagina: 5, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/023.jpg', id: '063-gris-claro', pagina: 3, paneles: ['frente', 'espalda', 'lado'] },
  // Baggy Extra Cargo 069 y 070
  { archivo: 'dic/020.jpg', id: '069-negro', pagina: 18, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/002.jpg', id: '069-gris', pagina: 16, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/019.jpg', id: '070-hielo', pagina: 22, paneles: ['espalda', 'lado', 'frente'] },
  { archivo: 'dic/016.jpg', id: '070-dirty', pagina: 21, paneles: ['espalda', 'lado', 'frente'] },
  // Relax Fit TikTok con Rotos 074
  { archivo: 'dic/006.jpg', id: '074-negro', pagina: 38, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/007.jpg', id: '074-gris-oscuro', pagina: 36, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/008.jpg', id: '074-gris-claro', pagina: 35, paneles: ['frente', 'lado', 'espalda'] },
  // Skate Fit 072 y 073
  { archivo: 'dic/015.jpg', id: '072-stone', pagina: 29, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/017.jpg', id: '072-azul-industrial', pagina: 27, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/001.jpg', id: '073-cafe', pagina: 33, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/014.jpg', id: '073-oxidado', pagina: 31, paneles: ['frente', 'lado', 'espalda'] },
  // Skate Fit Jacquard 083 y Super Baggy Doha 084
  { archivo: 'dic/005.jpg', id: '083-verde', pagina: 52, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'dic/004.jpg', id: '084-azul', pagina: 54, paneles: ['frente', 'lado', 'espalda'] },
  // Fichas con modelo (Skate Fit tipo Cargo 024, Relax Fit TikTok Liso 075, Trendy Fit Desflecado 064)
  { archivo: 'dic/009.jpg', id: '024-oxidado', modo: 'modelo', paneles: ['frente', 'espalda', 'detalle'] },
  { archivo: 'dic/010.jpg', id: '075-hielo', modo: 'modelo', paneles: ['frente', 'espalda', 'detalle'] },
  { archivo: 'dic/011.jpg', id: '064-hielo', modo: 'modelo', paneles: ['frente', 'espalda', 'detalle'] },
  { archivo: 'dic/012.jpg', id: '064-stone', modo: 'modelo', paneles: ['frente', 'espalda', 'detalle'] },
];

export const LOGO = 'Logo.JPG.jpeg';
export const VIDEO = 'WhatsApp Video 2026-11-29 at 5.19.13 PM.mp4';
