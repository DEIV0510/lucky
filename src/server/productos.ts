// Productos, colores (variantes), tallas, fotos por color y categorías. Todo queda en el borrador
// (tocar) hasta publicar, y cada cambio se anota en el historial.
import { uno, todos, correr, tx, tocar, ahora } from './db';
import { registrar } from './auditoria';
import { aSlug, SLUG, colorHex } from './panel';

export const ESTADOS_PRODUCTO = { publicado: 'Publicado', borrador: 'Borrador', oculto: 'Oculto', archivado: 'Archivado' } as const;
export type EstadoProducto = keyof typeof ESTADOS_PRODUCTO;
export const VISTAS = { '': 'Sin vista', frente: 'Frente', espalda: 'Espalda', lado: 'Lado', detalle: 'Detalle' } as const;
export type VistaFoto = keyof typeof VISTAS;

const REF = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/;
const TALLA = /^[A-Za-z0-9./-]{1,8}$/;

const producto = (id: number) => {
  const p = uno('SELECT * FROM productos WHERE id = ?', id);
  if (!p) throw new Error('Ese producto no existe.');
  return p;
};
const variante = (id: number) => {
  const v = uno('SELECT v.*, p.nombre AS pnombre, p.ref FROM variantes v JOIN productos p ON p.id = v.producto_id WHERE v.id = ?', id);
  if (!v) throw new Error('Ese color no existe.');
  return v;
};
const tocado = (pid: number) => {
  correr('UPDATE productos SET actualizado = ? WHERE id = ?', ahora(), pid);
  tocar();
};

/** slug libre (agrega -2, -3… si ya existe) */
export function slugLibre(base: string, menos?: number) {
  const b = aSlug(base) || 'producto';
  let s = b;
  for (let i = 2; uno('SELECT 1 FROM productos WHERE slug = ? AND id IS NOT ?', s, menos ?? null); i++) s = `${b}-${i}`;
  return s;
}

/** siguiente código libre para prendas de consulta: M-290, H-168… */
export function siguienteCodigo(linea: 'mujer' | 'hombre') {
  const pre = linea === 'mujer' ? 'M-' : 'H-';
  const n = todos("SELECT ref FROM productos WHERE ref LIKE ? || '%'", pre)
    .map((r) => Number(String(r.ref).slice(2)))
    .filter(Number.isFinite);
  return pre + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
}

export interface DatosBasicos {
  nombre: string;
  ref: string;
  slug: string;
  linea: 'hombre' | 'mujer';
  tipo: 'pedido' | 'consulta';
  fit: string;
  resumen: string;
  precio: number | null;
  precio_parcial: boolean;
  estado: EstadoProducto;
  orden: number;
  seo_titulo: string;
  seo_descripcion: string;
}

function validaBasicos(d: Pick<DatosBasicos, 'nombre' | 'ref' | 'tipo' | 'precio'>) {
  if (d.nombre.length < 2) throw new Error('Escribe el nombre del producto.');
  if (!REF.test(d.ref)) throw new Error('La referencia solo puede tener letras, números y guiones (hasta 20).');
  if (d.precio !== null && (d.precio < 0 || d.precio > 100_000_000)) throw new Error('El precio no es válido.');
}

export function crearProducto(d: { nombre: string; ref: string; linea: 'hombre' | 'mujer'; tipo: 'pedido' | 'consulta'; precio: number | null }, adminId: number) {
  validaBasicos(d);
  if (uno('SELECT 1 FROM productos WHERE ref = ?', d.ref)) throw new Error(`Ya existe un producto con la referencia ${d.ref}.`);
  return tx(() => {
    const t = ahora();
    const orden = Number(uno('SELECT COALESCE(MAX(orden), 0) + 1 AS n FROM productos')!.n);
    const slug = slugLibre(`${d.nombre} ${d.ref.replace(/^[MH]-/, '')}`);
    const r = correr(
      `INSERT INTO productos (slug, nombre, tipo, linea, ref, precio, estado, orden, creado, actualizado) VALUES (?, ?, ?, ?, ?, ?, 'borrador', ?, ?, ?)`,
      slug,
      d.nombre,
      d.tipo,
      d.linea,
      d.ref,
      d.precio,
      orden,
      t,
      t,
    );
    tocar();
    registrar(adminId, 'crear', 'producto', String(r.id), `Creó el producto ${d.nombre} · ${d.ref} (borrador)`);
    return r.id;
  });
}

export function guardarBasicos(id: number, d: DatosBasicos, adminId: number) {
  const antes = producto(id);
  validaBasicos(d);
  if (!SLUG.test(d.slug) || d.slug.length > 90) throw new Error('La dirección (slug) solo puede tener minúsculas, números y guiones.');
  if (uno('SELECT 1 FROM productos WHERE slug = ? AND id <> ?', d.slug, id)) throw new Error('Otro producto ya usa esa dirección (slug).');
  if (uno('SELECT 1 FROM productos WHERE ref = ? AND id <> ?', d.ref, id)) throw new Error(`Otro producto ya usa la referencia ${d.ref}.`);
  if (d.tipo === 'pedido' && d.precio === null && d.estado === 'publicado') throw new Error('Un producto que se pide desde la web necesita precio para publicarse.');
  tx(() => {
    correr(
      `UPDATE productos SET nombre = ?, ref = ?, slug = ?, linea = ?, tipo = ?, fit = ?, resumen = ?, precio = ?, precio_parcial = ?, estado = ?, orden = ?,
       seo_titulo = ?, seo_descripcion = ?, actualizado = ? WHERE id = ?`,
      d.nombre,
      d.ref,
      d.slug,
      d.linea,
      d.tipo,
      d.fit,
      d.resumen,
      d.precio,
      d.precio_parcial ? 1 : 0,
      d.estado,
      d.orden,
      d.seo_titulo,
      d.seo_descripcion,
      ahora(),
      id,
    );
    tocar();
    const cambios: string[] = [];
    for (const k of ['nombre', 'ref', 'slug', 'linea', 'tipo', 'fit', 'precio', 'estado'] as const) if (String(antes[k] ?? '') !== String(d[k] ?? '')) cambios.push(`${k}: ${antes[k] ?? '—'} → ${d[k] ?? '—'}`);
    registrar(adminId, 'editar', 'producto', String(id), `Editó ${d.nombre} · ${d.ref}${cambios.length ? ` (${cambios.join('; ')})` : ''}`, {
      antes: { ...antes },
      despues: d,
    });
  });
}

export function cambiarEstado(ids: number[], estado: EstadoProducto, adminId: number) {
  if (!(estado in ESTADOS_PRODUCTO)) throw new Error('Estado inválido.');
  return tx(() => {
    let n = 0;
    for (const id of ids.slice(0, 500)) {
      const p = uno('SELECT nombre, ref, estado, tipo, precio FROM productos WHERE id = ?', id);
      if (!p || p.estado === estado) continue;
      if (estado === 'publicado' && p.tipo === 'pedido' && p.precio == null) continue;
      correr('UPDATE productos SET estado = ?, actualizado = ? WHERE id = ?', estado, ahora(), id);
      n++;
    }
    if (n) {
      tocar();
      registrar(adminId, 'estado', 'producto', ids.slice(0, 20).join(','), `Pasó ${n} ${n === 1 ? 'producto' : 'productos'} a «${ESTADOS_PRODUCTO[estado]}»`);
    }
    return n;
  });
}

export function borrarProducto(id: number, adminId: number) {
  const p = producto(id);
  if (p.estado === 'publicado') throw new Error('Primero archívalo u ocúltalo: no se borra un producto publicado.');
  tx(() => {
    correr('DELETE FROM productos WHERE id = ?', id);
    tocar();
    registrar(adminId, 'borrar', 'producto', String(id), `Borró el producto ${p.nombre} · ${p.ref}`, { antes: { ...p } });
  });
}

export function duplicarProducto(id: number, adminId: number) {
  const p = producto(id);
  return tx(() => {
    let ref = `${p.ref}-C`;
    for (let i = 2; uno('SELECT 1 FROM productos WHERE ref = ?', ref); i++) ref = `${p.ref}-C${i}`;
    const t = ahora();
    const r = correr(
      `INSERT INTO productos (slug, nombre, tipo, linea, ref, fit, resumen, precio, precio_parcial, estado, orden, controlar_stock, seo_titulo, seo_descripcion, creado, actualizado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'borrador', ?, 0, '', '', ?, ?)`,
      slugLibre(`${p.nombre} ${ref}`),
      `${p.nombre} (copia)`,
      p.tipo,
      p.linea,
      ref,
      p.fit,
      p.resumen,
      p.precio,
      p.precio_parcial,
      p.orden + 1,
      t,
      t,
    );
    const nuevo = r.id;
    for (const x of todos('SELECT talla, orden FROM tallas WHERE producto_id = ?', id)) correr('INSERT INTO tallas (producto_id, talla, orden) VALUES (?, ?, ?)', nuevo, x.talla, x.orden);
    for (const x of todos('SELECT categoria_id, orden FROM producto_categorias WHERE producto_id = ?', id))
      correr('INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES (?, ?, ?)', nuevo, x.categoria_id, x.orden);
    for (const v of todos('SELECT * FROM variantes WHERE producto_id = ? ORDER BY orden, id', id)) {
      const nv = correr('INSERT INTO variantes (producto_id, nombre, color, swatch, sinfondo, orden) VALUES (?, ?, ?, ?, ?, ?)', nuevo, v.nombre, v.color, v.swatch, v.sinfondo, v.orden).id;
      for (const f of todos('SELECT foto_id, vista, orden FROM variante_fotos WHERE variante_id = ?', v.id))
        correr('INSERT INTO variante_fotos (variante_id, foto_id, vista, orden) VALUES (?, ?, ?, ?)', nv, f.foto_id, f.vista, f.orden);
    }
    tocar();
    registrar(adminId, 'crear', 'producto', String(nuevo), `Duplicó ${p.nombre} · ${p.ref} como ${ref}`);
    return nuevo;
  });
}

/** Tallas en el orden escrito: «28, 30, 32» o «S M L XL». */
export function guardarTallas(id: number, texto: string, adminId: number) {
  const p = producto(id);
  const lista = [
    ...new Set(
      texto
        .split(/[,;\s]+/)
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
  if (lista.length > 30) throw new Error('Máximo 30 tallas.');
  const mala = lista.find((t) => !TALLA.test(t));
  if (mala) throw new Error(`La talla «${mala}» no es válida (letras, números, punto o guion; hasta 8).`);
  tx(() => {
    const antes = todos('SELECT talla FROM tallas WHERE producto_id = ? ORDER BY orden', id).map((t) => t.talla);
    correr('DELETE FROM tallas WHERE producto_id = ?', id);
    lista.forEach((t, i) => correr('INSERT INTO tallas (producto_id, talla, orden) VALUES (?, ?, ?)', id, t, i));
    // el inventario de tallas que ya no existen se descarta
    correr(`DELETE FROM existencias WHERE variante_id IN (SELECT id FROM variantes WHERE producto_id = ?) AND talla NOT IN (${lista.map(() => '?').join(',') || "''"})`, id, ...lista);
    tocado(id);
    registrar(adminId, 'tallas', 'producto', String(id), `Tallas de ${p.nombre} · ${p.ref}: ${antes.join(', ') || '—'} → ${lista.join(', ') || '—'}`);
  });
}

export function guardarCategorias(id: number, cats: number[], adminId: number) {
  const p = producto(id);
  const validas = cats.filter((c) => uno('SELECT 1 FROM categorias WHERE id = ?', c));
  tx(() => {
    correr('DELETE FROM producto_categorias WHERE producto_id = ?', id);
    validas.forEach((c, i) => correr('INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES (?, ?, ?)', id, c, i));
    tocado(id);
    const nombres = validas.map((c) => uno('SELECT nombre FROM categorias WHERE id = ?', c)!.nombre).join(', ');
    registrar(adminId, 'categorias', 'producto', String(id), `Categorías de ${p.nombre} · ${p.ref}: ${nombres || 'ninguna'}`);
  });
}

// ─── colores (variantes) ───
function validaVariante(nombre: string, color: string, swatch: string) {
  if (nombre.length > 40) throw new Error('El nombre del color es muy largo (máximo 40).');
  if (!SLUG.test(color) || color.length > 30) throw new Error('El identificador del color solo puede tener minúsculas, números y guiones.');
  if (swatch && !colorHex(swatch)) throw new Error('El color de muestra debe ser #rrggbb.');
}

export function agregarVariante(pid: number, nombre: string, swatch: string, adminId: number) {
  const p = producto(pid);
  let color = aSlug(nombre, 30) || 'unico';
  for (let i = 2; uno('SELECT 1 FROM variantes WHERE producto_id = ? AND color = ?', pid, color); i++) color = `${aSlug(nombre, 26) || 'color'}-${i}`;
  validaVariante(nombre, color, swatch);
  return tx(() => {
    const orden = Number(uno('SELECT COALESCE(MAX(orden), -1) + 1 AS n FROM variantes WHERE producto_id = ?', pid)!.n);
    const r = correr('INSERT INTO variantes (producto_id, nombre, color, swatch, orden) VALUES (?, ?, ?, ?, ?)', pid, nombre, color, colorHex(swatch), orden);
    tocado(pid);
    registrar(adminId, 'crear', 'color', String(r.id), `Agregó el color «${nombre || 'sin nombre'}» a ${p.nombre} · ${p.ref}`);
    return r.id;
  });
}

export function guardarVariante(vid: number, nombre: string, color: string, swatch: string, adminId: number) {
  const v = variante(vid);
  validaVariante(nombre, color, swatch);
  if (uno('SELECT 1 FROM variantes WHERE producto_id = ? AND color = ? AND id <> ?', v.producto_id, color, vid)) throw new Error('Ese identificador de color ya existe en este producto.');
  tx(() => {
    correr('UPDATE variantes SET nombre = ?, color = ?, swatch = ? WHERE id = ?', nombre, color, colorHex(swatch), vid);
    tocado(v.producto_id);
    registrar(adminId, 'editar', 'color', String(vid), `Editó el color «${v.nombre}» de ${v.pnombre} · ${v.ref}${v.nombre !== nombre ? ` → «${nombre}»` : ''}`);
  });
}

export function borrarVariante(vid: number, adminId: number) {
  const v = variante(vid);
  tx(() => {
    correr('DELETE FROM variantes WHERE id = ?', vid);
    tocado(v.producto_id);
    registrar(adminId, 'borrar', 'color', String(vid), `Quitó el color «${v.nombre || v.color}» de ${v.pnombre} · ${v.ref}`);
  });
}

function mover(tabla: 'variantes' | 'categorias', id: number, dir: -1 | 1, filtro: string, valor: number | null) {
  const lista = todos(`SELECT id FROM ${tabla} WHERE ${filtro} ORDER BY orden, id`, ...(valor === null ? [] : [valor])).map((r) => r.id as number);
  const i = lista.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= lista.length) return false;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  lista.forEach((x, k) => correr(`UPDATE ${tabla} SET orden = ? WHERE id = ?`, k, x));
  return true;
}

export function moverVariante(vid: number, dir: -1 | 1, adminId: number) {
  const v = variante(vid);
  tx(() => {
    if (mover('variantes', vid, dir, 'producto_id = ?', v.producto_id)) {
      tocado(v.producto_id);
      registrar(adminId, 'orden', 'color', String(vid), `Cambió el orden de los colores de ${v.pnombre} · ${v.ref}`);
    }
  });
}

// ─── fotos de cada color ───
export function agregarFotos(vid: number, fotos: string[], adminId: number) {
  const v = variante(vid);
  return tx(() => {
    let orden = Number(uno('SELECT COALESCE(MAX(orden), -1) + 1 AS n FROM variante_fotos WHERE variante_id = ?', vid)!.n);
    let n = 0;
    for (const f of fotos) {
      if (!uno('SELECT 1 FROM fotos WHERE id = ? AND borrada = 0', f)) continue;
      const r = correr('INSERT OR IGNORE INTO variante_fotos (variante_id, foto_id, vista, orden) VALUES (?, ?, ?, ?)', vid, f, '', orden++);
      n += r.cambios;
    }
    if (n) {
      tocado(v.producto_id);
      registrar(adminId, 'fotos', 'color', String(vid), `Agregó ${n} ${n === 1 ? 'foto' : 'fotos'} al color «${v.nombre || v.color}» de ${v.pnombre} · ${v.ref}`);
    }
    return n;
  });
}

export function quitarFoto(vid: number, foto: string, adminId: number) {
  const v = variante(vid);
  tx(() => {
    if (correr('DELETE FROM variante_fotos WHERE variante_id = ? AND foto_id = ?', vid, foto).cambios) {
      tocado(v.producto_id);
      registrar(adminId, 'fotos', 'color', String(vid), `Quitó una foto del color «${v.nombre || v.color}» de ${v.pnombre} · ${v.ref}`);
    }
  });
}

export function vistaFoto(vid: number, foto: string, vista: VistaFoto, adminId: number) {
  const v = variante(vid);
  if (!(vista in VISTAS)) throw new Error('Vista inválida.');
  tx(() => {
    // una sola foto por vista en cada color
    if (vista) correr("UPDATE variante_fotos SET vista = '' WHERE variante_id = ? AND vista = ? AND foto_id <> ?", vid, vista, foto);
    correr('UPDATE variante_fotos SET vista = ? WHERE variante_id = ? AND foto_id = ?', vista, vid, foto);
    tocado(v.producto_id);
    registrar(adminId, 'fotos', 'color', String(vid), `Marcó una foto como «${VISTAS[vista]}» en ${v.pnombre} · ${v.ref} (${v.nombre || v.color})`);
  });
}

export function moverFoto(vid: number, foto: string, dir: -1 | 1, adminId: number) {
  const v = variante(vid);
  tx(() => {
    const lista = todos('SELECT foto_id FROM variante_fotos WHERE variante_id = ? ORDER BY orden, rowid', vid).map((r) => r.foto_id as string);
    const i = lista.indexOf(foto);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    lista.forEach((f, k) => correr('UPDATE variante_fotos SET orden = ? WHERE variante_id = ? AND foto_id = ?', k, vid, f));
    tocado(v.producto_id);
    registrar(adminId, 'orden', 'color', String(vid), `Cambió el orden de las fotos de ${v.pnombre} · ${v.ref} (${v.nombre || v.color})`);
  });
}

export function ponerSinfondo(vid: number, foto: string | null, adminId: number) {
  const v = variante(vid);
  if (foto && !uno('SELECT 1 FROM fotos WHERE id = ? AND borrada = 0', foto)) throw new Error('Esa foto no existe.');
  tx(() => {
    correr('UPDATE variantes SET sinfondo = ? WHERE id = ?', foto, vid);
    tocado(v.producto_id);
    registrar(adminId, 'fotos', 'color', String(vid), `${foto ? 'Puso' : 'Quitó'} la foto sin fondo de ${v.pnombre} · ${v.ref} (${v.nombre || v.color})`);
  });
}

// ─── categorías ───
export interface DatosCategoria {
  nombre: string;
  singular: string;
  slug: string;
  intro: string;
  visible: boolean;
  seo_titulo: string;
  seo_descripcion: string;
}
function validaCategoria(d: DatosCategoria, id: number | null) {
  if (d.nombre.length < 2 || d.singular.length < 2) throw new Error('Escribe el nombre en plural y en singular.');
  if (!SLUG.test(d.slug) || d.slug.length > 40) throw new Error('La dirección solo puede tener minúsculas, números y guiones.');
  if (uno('SELECT 1 FROM categorias WHERE slug = ? AND id IS NOT ?', d.slug, id)) throw new Error('Ya hay otra categoría con esa dirección.');
}
export function crearCategoria(d: DatosCategoria, adminId: number) {
  validaCategoria(d, null);
  return tx(() => {
    const orden = Number(uno('SELECT COALESCE(MAX(orden), -1) + 1 AS n FROM categorias')!.n);
    const r = correr(
      'INSERT INTO categorias (slug, nombre, singular, intro, orden, visible, seo_titulo, seo_descripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      d.slug,
      d.nombre,
      d.singular,
      d.intro,
      orden,
      d.visible ? 1 : 0,
      d.seo_titulo,
      d.seo_descripcion,
    );
    tocar();
    registrar(adminId, 'crear', 'categoria', String(r.id), `Creó la categoría «${d.nombre}»`);
    return r.id;
  });
}
export function guardarCategoria(id: number, d: DatosCategoria, adminId: number) {
  const antes = uno('SELECT * FROM categorias WHERE id = ?', id);
  if (!antes) throw new Error('Esa categoría no existe.');
  validaCategoria(d, id);
  tx(() => {
    correr(
      'UPDATE categorias SET slug = ?, nombre = ?, singular = ?, intro = ?, visible = ?, seo_titulo = ?, seo_descripcion = ? WHERE id = ?',
      d.slug,
      d.nombre,
      d.singular,
      d.intro,
      d.visible ? 1 : 0,
      d.seo_titulo,
      d.seo_descripcion,
      id,
    );
    tocar();
    registrar(adminId, 'editar', 'categoria', String(id), `Editó la categoría «${d.nombre}»`, { antes: { ...antes }, despues: d });
  });
}
export function borrarCategoria(id: number, adminId: number) {
  const c = uno('SELECT * FROM categorias WHERE id = ?', id);
  if (!c) throw new Error('Esa categoría no existe.');
  const n = Number(uno('SELECT COUNT(*) AS n FROM producto_categorias WHERE categoria_id = ?', id)!.n);
  if (n) throw new Error(`La categoría tiene ${n} prendas. Pásalas a otra categoría u ocúltala en vez de borrarla.`);
  tx(() => {
    correr('DELETE FROM categorias WHERE id = ?', id);
    tocar();
    registrar(adminId, 'borrar', 'categoria', String(id), `Borró la categoría «${c.nombre}»`);
  });
}
export function moverCategoria(id: number, dir: -1 | 1, adminId: number) {
  tx(() => {
    if (mover('categorias', id, dir, '1 = 1', null)) {
      tocar();
      registrar(adminId, 'orden', 'categoria', String(id), 'Cambió el orden de las categorías');
    }
  });
}
