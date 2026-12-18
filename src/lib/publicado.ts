// Lo publicado: contenido/sitio.json (lo escribe «Publicar» del panel con un commit en main).
// Las páginas de la tienda se arman con esto al compilar.
import datos from '../../contenido/sitio.json';
import type { Sitio } from './tipos';

export const publicado = (): Sitio => datos as unknown as Sitio;
