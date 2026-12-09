// Enlaces del menú principal (cabecera y menú del celular).
// id = sección de la portada que marca el enlace al bajar; seccion = página que lo marca como actual.
export const menu = [
  { href: '/hombre/', texto: 'Hombre', id: 'coleccion', seccion: 'hombre' },
  { href: '/mujer/', texto: 'Mujer', id: 'mujer', seccion: 'mujer' },
  { href: '/#tienda', texto: 'La tienda', id: 'tienda', seccion: undefined },
  { href: '#contacto', texto: 'Contacto', id: 'contacto', seccion: undefined },
] as const;
