// Secciones del panel y cuáles están encendidas.
// Por ahora el dueño solo quiere productos e imágenes (18-dic-2026). Las demás siguen en el código:
// para encender una, pon `activa: true` y aparece en el menú y se abre su ruta. Apagada, su ruta
// redirige a Productos (y sus envíos se rechazan en el servidor), aunque alguien escriba la URL.

export interface Seccion {
  id: string;
  href: string;
  texto: string;
  grupo: string;
  activa: boolean;
}

export const SECCIONES_PANEL: Seccion[] = [
  { id: 'resumen', href: '/admin/', texto: 'Resumen', grupo: '', activa: false },
  { id: 'productos', href: '/admin/productos/', texto: 'Productos', grupo: 'Tienda', activa: true },
  { id: 'inventario', href: '/admin/inventario/', texto: 'Inventario', grupo: 'Tienda', activa: false },
  { id: 'imagenes', href: '/admin/imagenes/', texto: 'Imágenes', grupo: 'Tienda', activa: true },
  { id: 'pedidos', href: '/admin/pedidos/', texto: 'Pedidos', grupo: 'Tienda', activa: false },
  { id: 'inicio', href: '/admin/inicio/', texto: 'Página principal', grupo: 'Contenido', activa: false },
  { id: 'banners', href: '/admin/banners/', texto: 'Banners', grupo: 'Contenido', activa: false },
  { id: 'menus', href: '/admin/menus/', texto: 'Menús', grupo: 'Contenido', activa: false },
  { id: 'paginas', href: '/admin/paginas/', texto: 'Páginas y políticas', grupo: 'Contenido', activa: false },
  { id: 'diseno', href: '/admin/diseno/', texto: 'Diseño e identidad', grupo: 'Marca y ventas', activa: false },
  { id: 'negocio', href: '/admin/negocio/', texto: 'Información comercial', grupo: 'Marca y ventas', activa: false },
  { id: 'whatsapp', href: '/admin/whatsapp/', texto: 'WhatsApp', grupo: 'Marca y ventas', activa: false },
  { id: 'seo', href: '/admin/seo/', texto: 'SEO', grupo: 'Marca y ventas', activa: false },
  { id: 'historial', href: '/admin/historial/', texto: 'Historial', grupo: 'Sistema', activa: false },
  { id: 'respaldos', href: '/admin/respaldos/', texto: 'Copias de seguridad', grupo: 'Sistema', activa: false },
  { id: 'configuracion', href: '/admin/configuracion/', texto: 'Configuración', grupo: 'Sistema', activa: false },
];

/** Rutas que siempre funcionan: entrar, salir, vista previa, publicar y la contraseña. */
const SIEMPRE = ['/admin/entrar/', '/admin/salir/', '/admin/vista-previa/', '/admin/publicar/', '/admin/seguridad/'];

export const activa = (id: string) => SECCIONES_PANEL.some((s) => s.id === id && s.activa);

/** Primera sección encendida: adonde va el panel al entrar. */
export const INICIO_PANEL = SECCIONES_PANEL.find((s) => s.activa)?.href ?? '/admin/seguridad/';

export function rutaEncendida(ruta: string) {
  if (SIEMPRE.some((r) => ruta.startsWith(r))) return true;
  if (ruta === '/admin/' || ruta === '/admin') return activa('resumen');
  return SECCIONES_PANEL.some((s) => s.activa && s.href !== '/admin/' && ruta.startsWith(s.href));
}

/** Grupos del menú, solo con lo encendido. */
export function menuPanel() {
  const grupos: { titulo: string; enlaces: Seccion[] }[] = [];
  for (const s of SECCIONES_PANEL.filter((x) => x.activa)) {
    const g = grupos.find((x) => x.titulo === s.grupo) ?? grupos[grupos.push({ titulo: s.grupo, enlaces: [] }) - 1];
    g.enlaces.push(s);
  }
  return grupos;
}
