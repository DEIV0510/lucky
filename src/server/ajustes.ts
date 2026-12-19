// Ajustes del sitio (clave → JSON). Cada ajuste se completa con sus valores por defecto al leerlo,
// así una versión nueva del programa puede sumar campos sin migrar datos.
import { uno, correr, tocar } from './db';
import type { Tienda, Textos, Tema, Plantillas, Seo, IdSeccion } from '../lib/tipos';

export interface Config {
  guardarPedidos: boolean;
  respaldoAuto: boolean;
  respaldosMax: number;
  sesionHoras: number;
}
export interface MarcaAjuste {
  logo: string | null;
  icono: string | null;
  og: string | null;
}

export const COLORES_BASE: Record<string, { nombre: string; valor: string; uso: string }> = {
  tinta: { nombre: 'Tinta', valor: '#0b0b0b', uso: 'Texto, fondos oscuros y botones' },
  'tinta-2': { nombre: 'Tinta 2', valor: '#171716', uso: 'Fondos oscuros secundarios' },
  'tinta-3': { nombre: 'Tinta 3', valor: '#2a2a28', uso: 'Texto suave sobre claro' },
  papel: { nombre: 'Papel', valor: '#f3f3ef', uso: 'Fondo general' },
  hueso: { nombre: 'Hueso', valor: '#e8e8e2', uso: 'Fondos de fotos y bloques' },
  linea: { nombre: 'Línea', valor: '#d3d3cc', uso: 'Bordes y separadores' },
  gris: { nombre: 'Gris', valor: '#66665f', uso: 'Texto secundario' },
  lima: { nombre: 'Lima', valor: '#e0e497', uso: 'Acento claro (hover de botones)' },
  trebol: { nombre: 'Trébol', valor: '#bfcb79', uso: 'Acento del trébol' },
  'trebol-2': { nombre: 'Trébol 2', valor: '#a1af72', uso: 'Acento oscuro del trébol' },
  oliva: { nombre: 'Oliva', valor: '#4d5722', uso: 'Texto verde sobre claro' },
};

export const SECCIONES: { id: IdSeccion; nombre: string }[] = [
  { id: 'hero', nombre: 'Portada (inicio)' },
  { id: 'coleccion', nombre: 'Colección de jeans' },
  { id: 'mujer', nombre: 'Mujer' },
  { id: 'banners', nombre: 'Banners de portada' },
  { id: 'angulos', nombre: 'Cada ángulo' },
  { id: 'tienda', nombre: 'La tienda' },
];

export const DEFECTOS = {
  tienda: {
    nombre: 'LUCKY STORE',
    lema: 'Tu estilo. Tu actitud. Tu suerte.',
    whatsapp: '',
    instagram: '',
    tiktok: '',
    facebook: '',
    correo: '',
    telefono: '',
    direccion: { calle: '', barrio: '', ciudad: '', departamento: '', pais: 'Colombia', codigoPais: 'CO' },
    mapa: { nombre: '', placeId: '', lat: null, lng: null },
    horario: [],
  } as Tienda,
  textos: {
    hero: {
      lugar: 'Zarzal · Valle del Cauca',
      lineas: ['Tu estilo.', 'Tu actitud.', 'Tu suerte'],
      sub: 'Jeans para quienes no siguen tendencias, las hacen propias.',
      boton: 'Explorar colección',
      enlace: '#coleccion',
      bajar: 'Colección',
      mostrarPrecio: true,
    },
    heroJeans: [
      { ref: '069', color: 'negro' },
      { ref: '070', color: 'dirty' },
      { ref: '063', color: 'gris-claro' },
    ],
    coleccion: { titulo: 'Colección', fits: 'Relax · Baggy · Skate · Super Baggy', masTitulo: 'Más prendas de hombre', masPortada: 'H-167' },
    mujer: {
      titulo: 'Mujer',
      texto: 'Vestidos, conjuntos, jeans y tops.',
      boton: 'Ver todo Mujer',
      portadas: [
        { cat: 'vestidos', codigo: 'M-289' },
        { cat: 'conjuntos', codigo: 'M-029' },
        { cat: 'jeans', codigo: 'M-045' },
        { cat: 'tops', codigo: 'M-156' },
      ],
    },
    angulos: { titulo: 'Cada ángulo' },
    tienda: { titulo1: 'Pruébatelo', titulo2: 'en Zarzal', video: true },
    pie: { lema: 'Tu estilo.\nTu actitud.\nTu suerte.' },
    hombre: {
      titulo: 'Hombre',
      lead: 'referencias de jean con precio y tallas: agrégalas al pedido y lo confirmas por WhatsApp. Abajo, más prendas que te cotizamos por chat.',
      jeans: 'Jeans',
      masTitulo: 'Más prendas',
      masNota: 'Camisetas, camisas, buzos y chaquetas. Pregunta precio y tallas por WhatsApp o pásate por la Calle 9 #10-79.',
    },
    mujerPagina: { titulo: 'Mujer', lead: '' },
    ficha: {
      disponibilidad: 'Se confirma por WhatsApp',
      notaPedido: 'Confirmamos disponibilidad de talla y color por WhatsApp antes de cerrar tu compra.',
      vacio: 'Todavía no hay nada aquí.',
    },
    noEncontrada: { titulo: 'Esta vez no hubo suerte', texto: 'La página que buscas no existe o cambió de dirección.' },
  } as Textos,
  secciones: SECCIONES.map((s) => ({ id: s.id, visible: true })),
  tema: { colores: {}, fuente: 'archivo' } as Tema,
  marca: { logo: null, icono: null, og: null } as MarcaAjuste,
  plantillas: {
    pedidoSaludo: 'Hola {tienda}, quiero hacer este pedido:',
    pedidoCierre: '¿Me confirman disponibilidad, por favor?',
    consultaIntro: 'Hola, quiero preguntar por:',
    flotante: true,
    comprarAhora: true,
  } as Plantillas,
  seo: {
    inicio: { titulo: '', descripcion: '' },
    hombre: { titulo: '', descripcion: '' },
    mujer: { titulo: '', descripcion: '' },
    indexar: true,
  } as Seo,
  config: { guardarPedidos: true, respaldoAuto: true, respaldosMax: 14, sesionHoras: 8 } as Config,
};
export type ClaveAjuste = keyof typeof DEFECTOS;

const esObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** mezcla profunda: lo guardado gana, pero solo con el mismo tipo que el valor por defecto */
function mezcla<T>(defecto: T, guardado: unknown): T {
  if (esObjeto(defecto) && esObjeto(guardado)) {
    const r: Record<string, unknown> = { ...defecto };
    for (const k of Object.keys(guardado)) {
      // colores del tema: diccionario libre
      r[k] = k in defecto ? mezcla((defecto as Record<string, unknown>)[k], guardado[k]) : guardado[k];
    }
    return r as T;
  }
  if (Array.isArray(defecto)) return (Array.isArray(guardado) ? guardado : defecto) as T;
  if (defecto === null) return (guardado ?? null) as T;
  if (guardado === null && typeof defecto !== 'boolean') return guardado as T;
  return (typeof guardado === typeof defecto ? guardado : defecto) as T;
}

export function ajuste<K extends ClaveAjuste>(clave: K): (typeof DEFECTOS)[K] {
  const fila = uno('SELECT valor FROM ajustes WHERE clave = ?', clave);
  let guardado: unknown;
  try {
    guardado = fila ? JSON.parse(fila.valor) : undefined;
  } catch {
    guardado = undefined;
  }
  return mezcla(structuredClone(DEFECTOS[clave]), guardado);
}

/** Guarda un ajuste. Los de contenido marcan el borrador como cambiado; config y seguridad no. */
export function ponAjuste<K extends ClaveAjuste>(clave: K, valor: (typeof DEFECTOS)[K], contenido = clave !== 'config') {
  correr(
    'INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    clave,
    JSON.stringify(valor),
  );
  if (contenido) tocar();
}
