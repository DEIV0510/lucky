// Forma de los datos que usa la tienda pública. El servidor la arma desde la base (src/server/sitio.ts)
// y la guarda entera al publicar: la tienda siempre muestra la última publicación.

export interface Foto {
  id: string;
  /** prefijo de la URL: `${base}-${ancho}.avif` */
  base: string;
  w: number;
  h: number;
  avif: number[];
  webp: number[];
  /** JPEG para compartir (opcional) */
  og?: string;
  alt?: string;
}

export type Vista = 'frente' | 'espalda' | 'lado' | 'detalle';

export interface Variante {
  id: number;
  /** id en la URL: ?color=negro */
  color: string;
  nombre: string;
  swatch: string;
  vistas: Partial<Record<Vista, Foto>>;
  /** recorte sin fondo para la portada */
  sinfondo?: Foto;
  /** tallas sin unidades (solo si la referencia lleva control de inventario) */
  agotadas?: string[];
}

/** Jean con precio que se agrega al pedido */
export interface Producto {
  id: number;
  slug: string;
  nombre: string;
  fit: string;
  ref: string;
  precio: number;
  tallas: string[];
  resumen: string;
  variantes: Variante[];
  stock: boolean;
  seo: { titulo: string; descripcion: string };
}

/** Prenda de consulta: precio y tallas por WhatsApp (los jeans llevan precio) */
export interface Prenda {
  id: number;
  codigo: string;
  linea: 'mujer' | 'hombre';
  slug: string;
  nombre: string;
  resumen: string;
  cats: string[];
  og: string;
  fotos: Foto[];
  colores?: { nombre: string; desde: number; hasta: number }[];
  precio?: number;
  /** la foto es un conjunto y el precio es solo del jean */
  soloJean?: boolean;
  seo: { titulo: string; descripcion: string };
}

export interface Categoria {
  id: string;
  nombre: string;
  singular: string;
  intro: string;
  seo: { titulo: string; descripcion: string };
}

export interface EnlaceMenu {
  texto: string;
  href: string;
  /** sección de la portada que lo marca al bajar */
  ancla: string;
  /** página que lo marca como actual */
  seccion: string;
}

export interface Banner {
  id: number;
  titulo: string;
  texto: string;
  boton: string;
  enlace: string;
  foto?: Foto;
  posicion: 'barra' | 'portada';
  desde: string;
  hasta: string;
}

export interface Pagina {
  slug: string;
  titulo: string;
  descripcion: string;
  contenido: string;
  enPie: boolean;
  actualizado: string;
}

export type IdSeccion = 'hero' | 'coleccion' | 'mujer' | 'banners' | 'angulos' | 'tienda';

export interface Tienda {
  nombre: string;
  lema: string;
  whatsapp: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  correo: string;
  telefono: string;
  direccion: { calle: string; barrio: string; ciudad: string; departamento: string; pais: string; codigoPais: string };
  mapa: { nombre: string; placeId: string; lat: number | null; lng: number | null };
  horario: { dias: string; horas: string }[];
}

export interface Textos {
  hero: { lugar: string; lineas: string[]; sub: string; boton: string; enlace: string; bajar: string; mostrarPrecio: boolean };
  heroJeans: { ref: string; color: string }[];
  coleccion: { titulo: string; fits: string; masTitulo: string; masPortada: string };
  mujer: { titulo: string; texto: string; boton: string; portadas: { cat: string; codigo: string }[] };
  angulos: { titulo: string };
  tienda: { titulo1: string; titulo2: string; video: boolean };
  pie: { lema: string };
  hombre: { titulo: string; lead: string; jeans: string; masTitulo: string; masNota: string };
  mujerPagina: { titulo: string; lead: string };
  ficha: { disponibilidad: string; notaPedido: string; vacio: string };
  noEncontrada: { titulo: string; texto: string };
}

export interface Tema {
  colores: Record<string, string>;
  fuente: 'archivo' | 'sistema';
}

export interface Marca {
  logo?: Foto;
  icono?: { v: string; base: string } | null;
  og?: string;
}

export interface Plantillas {
  pedidoSaludo: string;
  pedidoCierre: string;
  consultaIntro: string;
  flotante: boolean;
  comprarAhora: boolean;
}

export interface Seo {
  inicio: { titulo: string; descripcion: string };
  hombre: { titulo: string; descripcion: string };
  mujer: { titulo: string; descripcion: string };
  indexar: boolean;
}

export interface Sitio {
  /** número de publicación (0 = borrador en vista previa) */
  version: number;
  fecha: string;
  tienda: Tienda;
  textos: Textos;
  secciones: { id: IdSeccion; visible: boolean }[];
  tema: Tema;
  marca: Marca;
  plantillas: Plantillas;
  seo: Seo;
  menu: EnlaceMenu[];
  menuPie: EnlaceMenu[];
  banners: Banner[];
  productos: Producto[];
  prendas: Prenda[];
  categorias: Categoria[];
  paginas: Pagina[];
}

/** Lo que necesita el JavaScript del navegador (va embebido en cada página). */
export interface DatosCliente {
  v: number;
  tienda: { nombre: string; whatsapp: string };
  plantillas: Plantillas;
  productos: {
    slug: string;
    nombre: string;
    fit: string;
    ref: string;
    precio: number;
    tallas: string[];
    variantes: { id: number; color: string; nombre: string; vistas: Partial<Record<Vista, Foto>>; agotadas?: string[] }[];
  }[];
}
