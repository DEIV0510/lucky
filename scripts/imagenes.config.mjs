// Inventario del material original (carpeta LUCKY → _material/).
// Cada foto de WhatsApp es una ficha del catálogo del proveedor:
//   - panel grande a la derecha = vista frontal (la de mejor resolución)
//   - tres paneles chicos a la izquierda, de arriba abajo, en el orden de `paneles`
// Del panel grande se descarta el logo del proveedor y el recuadro de texto;
// de los chicos se usan solo espalda y lado (el frente chico repite la foto grande).
export const MATERIAL = '_material';

export const fichas = [
  { archivo: 'WhatsApp Image 2026-11-29 at 5.18.29 PM.jpeg', id: '063-gris-oscuro', pagina: 2, paneles: ['frente', 'espalda', 'lado'] },
  { archivo: 'WhatsApp Image 2026-11-29 at 5.18.28 PM (1).jpeg', id: '063-negro', pagina: 5, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'WhatsApp Image 2026-11-29 at 5.18.28 PM.jpeg', id: '063-gris-claro', pagina: 3, paneles: ['frente', 'espalda', 'lado'] },
  { archivo: 'WhatsApp Image 2026-11-29 at 5.18.29 PM (1).jpeg', id: '069-negro', pagina: 18, paneles: ['frente', 'lado', 'espalda'] },
  { archivo: 'WhatsApp Image 2026-11-29 at 5.18.30 PM (1).jpeg', id: '070-hielo', pagina: 22, paneles: ['espalda', 'lado', 'frente'] },
  { archivo: 'WhatsApp Image 2026-11-29 at 5.18.30 PM.jpeg', id: '070-dirty', pagina: 21, paneles: ['espalda', 'lado', 'frente'] },
];

export const LOGO = 'Logo.JPG.jpeg';
export const VIDEO = 'WhatsApp Video 2026-11-29 at 5.19.13 PM.mp4';
