// ─────────────────────────────────────────────────────────────────────────────
//  DATOS EDITABLES DE LA TIENDA
//  Todo lo que dice «PENDIENTE» está vacío a propósito: no se inventa.
//  Mientras un dato esté vacío, su botón o enlace NO aparece en la página
//  (así no quedan botones que no funcionan).
// ─────────────────────────────────────────────────────────────────────────────

export const TIENDA = {
  nombre: 'LUCKY STORE',
  lema: 'Tu estilo. Tu actitud. Tu suerte.',

  // WhatsApp de ventas con indicativo y solo dígitos (320 542 5193, confirmado por el usuario el 30-nov-2026;
  // es el teléfono de la ficha de Google Maps). Vacío: el pedido se arma y el cliente elige el chat.
  whatsapp: '573205425193',

  // Usuario de Instagram sin @ (confirmado por el usuario el 30-nov-2026). Vacío = no se muestra.
  instagram: 'lucky_store_zarzal',
  // Instagram de la línea de mujer «Lucky Womens», sin @. Sale de la captura que mandó el cliente con las
  // fotos del 7-dic-2026 (perfil lucky.womens: «Emprender con Lucky Womens…»). Vacío = no se muestra.
  instagramMujer: 'lucky.womens',
  // PENDIENTE (opcional): usuario de TikTok sin @ y página de Facebook (URL completa).
  tiktok: '',
  facebook: '',

  // PENDIENTE (opcional): correo de contacto.
  correo: '',

  direccion: {
    calle: 'Calle 9 #10-79',
    barrio: 'Barrio Centro',
    ciudad: 'Zarzal',
    departamento: 'Valle del Cauca',
    pais: 'Colombia',
    codigoPais: 'CO',
  },

  // Ficha de Google Maps «Lucky Store · Tienda de ropa · Calle 9 #10-79» (verificada el 29-nov-2026).
  // OJO: buscando solo la dirección, Google marca otro punto (Calle 9 #14C-10); por eso se usa el
  // identificador del lugar. Si la ficha cambia, buscar «Lucky Store Zarzal» en Maps y copiar el nuevo.
  mapa: {
    nombre: 'Lucky Store, Calle 9 #10-79, Zarzal, Valle del Cauca',
    placeId: 'ChIJ7ykAJLlJOI4RmmMIGsCpmm8',
    lat: 4.3948652,
    lng: -76.0727528,
  },

  // PENDIENTE: horario real. Ejemplo de formato: [{ dias: 'Lunes a sábado', horas: '9:00 a. m. – 8:00 p. m.' }]
  // Vacío = no se muestra.
  horario: [] as { dias: string; horas: string }[],
};

const soloDigitos = (s: string) => s.replace(/\D/g, '');

export const enlaces = {
  whatsapp: TIENDA.whatsapp ? `https://wa.me/${soloDigitos(TIENDA.whatsapp)}` : '',
  instagram: TIENDA.instagram ? `https://www.instagram.com/${TIENDA.instagram.replace(/^@/, '')}/` : '',
  instagramMujer: TIENDA.instagramMujer ? `https://www.instagram.com/${TIENDA.instagramMujer.replace(/^@/, '')}/` : '',
  tiktok: TIENDA.tiktok ? `https://www.tiktok.com/@${TIENDA.tiktok.replace(/^@/, '')}` : '',
  facebook: TIENDA.facebook,
  correo: TIENDA.correo ? `mailto:${TIENDA.correo}` : '',
  comoLlegar: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(TIENDA.mapa.nombre)}&destination_place_id=${TIENDA.mapa.placeId}`,
  mapa: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(TIENDA.mapa.nombre)}&query_place_id=${TIENDA.mapa.placeId}`,
};

export const redes = [
  { nombre: 'Instagram', href: enlaces.instagram },
  { nombre: 'Instagram Lucky Womens', href: enlaces.instagramMujer },
  { nombre: 'TikTok', href: enlaces.tiktok },
  { nombre: 'Facebook', href: enlaces.facebook },
].filter((r) => r.href);
