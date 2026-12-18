// Arma los datos de la tienda desde la base, publica (guarda una copia completa e inmutable)
// y restaura publicaciones anteriores al borrador.
import { createHash } from 'node:crypto';
import { uno, todos, correr, tx, tocar, cambios, ahora } from './db';
import { ajuste, ponAjuste } from './ajustes';
import { registrar } from './auditoria';
import type { Sitio, Foto, Producto, Prenda, Variante, Vista, Banner, EnlaceMenu, Categoria, Pagina } from '../lib/tipos';

const OG_DEFECTO = '/img/og-lucky-store.jpg';
const VISTAS: Vista[] = ['frente', 'espalda', 'lado', 'detalle'];

const json = <T>(s: string, defecto: T): T => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return defecto;
  }
};
export const fotoDeFila = (f: Record<string, any>): Foto => ({
  id: f.id,
  base: f.base,
  w: f.w,
  h: f.h,
  avif: json<number[]>(f.avif, []),
  webp: json<number[]>(f.webp, []),
  ...(f.og ? { og: f.og } : {}),
  ...(f.alt ? { alt: f.alt } : {}),
});

const agrupa = <T extends Record<string, any>>(filas: T[], clave: string) => {
  const m = new Map<number, T[]>();
  for (const f of filas) {
    const k = f[clave] as number;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(f);
  }
  return m;
};

/** Motivos por los que un producto no sale en la tienda aunque esté «publicado». */
export function faltantes(p: { tipo: string; linea: string; precio: number | null }, nTallas: number, variantes: { fotos: number }[], nCats: number) {
  const f: string[] = [];
  if (!variantes.length) f.push('no tiene colores');
  else if (variantes.some((v) => !v.fotos)) f.push('hay un color sin fotos');
  if (p.tipo === 'pedido') {
    if (p.precio == null) f.push('no tiene precio');
    if (!nTallas) f.push('no tiene tallas');
  } else if (p.linea === 'mujer' && !nCats) f.push('no tiene categoría visible');
  return f;
}

/** Arma los datos de la tienda con lo que hay ahora en las tablas (el borrador). */
export function armar(version: number): Sitio {
  const fotos = new Map(todos('SELECT * FROM fotos').map((f) => [f.id as string, fotoDeFila(f)]));
  const marcaA = ajuste('marca');
  const cats = todos('SELECT * FROM categorias WHERE visible = 1 ORDER BY orden, id');
  const slugCat = new Map(cats.map((c) => [c.id as number, c.slug as string]));
  const prods = todos("SELECT * FROM productos WHERE estado = 'publicado' ORDER BY orden, id");
  const tallas = agrupa(todos('SELECT * FROM tallas ORDER BY orden, id'), 'producto_id');
  const variantes = agrupa(todos('SELECT * FROM variantes ORDER BY orden, id'), 'producto_id');
  const vfotos = agrupa(todos('SELECT * FROM variante_fotos ORDER BY orden'), 'variante_id');
  const pcats = agrupa(todos('SELECT * FROM producto_categorias ORDER BY orden'), 'producto_id');

  const productos: Producto[] = [];
  const prendas: Prenda[] = [];
  for (const p of prods) {
    const vs = (variantes.get(p.id) ?? []).map((v) => ({ v, fs: (vfotos.get(v.id) ?? []).filter((x) => fotos.has(x.foto_id)) }));
    const ts = (tallas.get(p.id) ?? []).map((t) => String(t.talla));
    const cs = (pcats.get(p.id) ?? []).map((c) => slugCat.get(c.categoria_id)).filter((c): c is string => !!c);
    if (faltantes(p as any, ts.length, vs.map((x) => ({ fotos: x.fs.length })), cs.length).length) continue;
    const seo = { titulo: p.seo_titulo || '', descripcion: p.seo_descripcion || '' };

    if (p.tipo === 'pedido') {
      const variantesP: Variante[] = vs.map(({ v, fs }) => {
        const vistas: Partial<Record<Vista, Foto>> = {};
        // cada foto va a su vista; las que no dicen vista llenan los huecos en orden
        for (const f of fs) if (f.vista && !vistas[f.vista as Vista]) vistas[f.vista as Vista] = fotos.get(f.foto_id)!;
        for (const f of fs) {
          if (f.vista && vistas[f.vista as Vista]?.id === f.foto_id) continue;
          const libre = VISTAS.find((x) => !vistas[x]);
          if (libre) vistas[libre] = fotos.get(f.foto_id)!;
        }
        const sinfondo = v.sinfondo ? fotos.get(v.sinfondo) : undefined;
        return { id: v.id, color: v.color, nombre: v.nombre || 'Único', swatch: v.swatch || '#777777', vistas, ...(sinfondo ? { sinfondo } : {}) };
      });
      productos.push({ id: p.id, slug: p.slug, nombre: p.nombre, fit: p.fit, ref: p.ref, precio: p.precio, tallas: ts, resumen: p.resumen, variantes: variantesP, stock: false, seo });
    } else {
      const lista: Foto[] = [];
      const colores: { nombre: string; desde: number; hasta: number }[] = [];
      for (const { v, fs } of vs) {
        const desde = lista.length;
        for (const f of fs) lista.push(fotos.get(f.foto_id)!);
        if (v.nombre) colores.push({ nombre: v.nombre, desde, hasta: lista.length });
      }
      // los colores se muestran solo si todos los grupos de fotos tienen nombre
      const conColores = colores.length > 0 && colores.length === vs.length;
      prendas.push({
        id: p.id,
        codigo: p.ref,
        linea: p.linea,
        slug: p.slug,
        nombre: p.nombre,
        resumen: p.resumen || '',
        cats: p.linea === 'mujer' ? cs : [],
        og: lista[0].og || `${lista[0].base}-${lista[0].webp.at(-1)}.webp`,
        fotos: lista,
        ...(conColores ? { colores } : {}),
        ...(p.precio != null ? { precio: p.precio } : {}),
        ...(p.precio != null && p.precio_parcial ? { soloJean: true } : {}),
        seo,
      });
    }
  }

  const categorias: Categoria[] = cats.map((c) => ({
    id: c.slug,
    nombre: c.nombre,
    singular: c.singular,
    intro: c.intro,
    seo: { titulo: c.seo_titulo, descripcion: c.seo_descripcion },
  }));
  const menuDe = (zona: string): EnlaceMenu[] =>
    todos('SELECT * FROM menu WHERE zona = ? AND visible = 1 ORDER BY orden, id', zona).map((m) => ({ texto: m.texto, href: m.href, ancla: m.ancla, seccion: m.seccion }));
  const banners: Banner[] = todos('SELECT * FROM banners WHERE activo = 1 ORDER BY orden, id').map((b) => ({
    id: b.id,
    titulo: b.titulo,
    texto: b.texto,
    boton: b.boton,
    enlace: b.enlace,
    posicion: b.posicion,
    desde: b.desde,
    hasta: b.hasta,
    ...(b.foto_id && fotos.has(b.foto_id) ? { foto: fotos.get(b.foto_id) } : {}),
  }));
  const paginas: Pagina[] = todos('SELECT * FROM paginas WHERE visible = 1 ORDER BY orden, slug').map((p) => ({
    slug: p.slug,
    titulo: p.titulo,
    descripcion: p.descripcion,
    contenido: p.contenido,
    enPie: !!p.en_pie,
    actualizado: p.actualizado,
  }));
  const og = marcaA.og && fotos.get(marcaA.og);
  const icono = marcaA.icono ? uno('SELECT id, version FROM fotos WHERE id = ?', marcaA.icono) : undefined;

  return {
    version,
    fecha: ahora(),
    tienda: ajuste('tienda'),
    textos: ajuste('textos'),
    secciones: ajuste('secciones'),
    tema: ajuste('tema'),
    marca: {
      logo: (marcaA.logo && fotos.get(marcaA.logo)) || fotos.get('logo'),
      icono: icono ? { v: String(icono.version), base: `/media/${icono.id}-v${icono.version}` } : null,
      og: og ? og.og || `${og.base}-${og.webp.at(-1)}.webp` : OG_DEFECTO,
    },
    plantillas: ajuste('plantillas'),
    seo: ajuste('seo'),
    menu: menuDe('principal'),
    menuPie: menuDe('pie'),
    banners,
    productos,
    prendas,
    categorias,
    paginas,
  };
}

// ─── inventario en vivo (no espera a publicar) ───
const G = globalThis as unknown as { __luckyStock?: { v: number } };
const stock = (G.__luckyStock ??= { v: 0 });
export const tocarStock = () => void stock.v++;
export const versionStock = () => stock.v;

function conStock(s: Sitio): Sitio {
  const control = new Set(todos('SELECT id FROM productos WHERE controlar_stock = 1').map((r) => r.id as number));
  if (!control.size) return s;
  const ex = todos('SELECT variante_id, talla, cantidad FROM existencias');
  const hay = new Map(ex.map((e) => [`${e.variante_id}|${e.talla}`, e.cantidad as number]));
  return {
    ...s,
    productos: s.productos.map((p) =>
      control.has(p.id)
        ? { ...p, stock: true, variantes: p.variantes.map((v) => ({ ...v, agotadas: p.tallas.filter((t) => !(hay.get(`${v.id}|${t}`)! > 0)) })) }
        : p,
    ),
  };
}

// ─── cachés en memoria ───
const C = globalThis as unknown as { __luckyCache?: { pub?: { id: number; s: Sitio }; final?: { k: string; s: Sitio }; borr?: { k: string; s: Sitio } } };
const cache = (C.__luckyCache ??= {});
export function limpiarCaches() {
  cache.pub = cache.final = cache.borr = undefined;
  stock.v++;
}

export const ultimaPublicacion = () => uno('SELECT id, fecha, cambios FROM publicaciones ORDER BY id DESC LIMIT 1');

/** Lo que ve el público: la última publicación + inventario en vivo. */
export function publicado(): Sitio {
  const u = ultimaPublicacion();
  if (!u) throw new Error('No hay ninguna publicación');
  if (cache.pub?.id !== u.id) {
    const fila = uno('SELECT datos FROM publicaciones WHERE id = ?', u.id)!;
    cache.pub = { id: u.id, s: JSON.parse(fila.datos) };
  }
  const k = `${u.id}:${stock.v}`;
  if (cache.final?.k !== k) cache.final = { k, s: conStock(cache.pub!.s) };
  return cache.final.s;
}
export const versionPublica = () => `${ultimaPublicacion()?.id ?? 0}.${stock.v}`;

/** Vista previa para el administrador: el borrador tal cual está. */
export function borrador(): Sitio {
  const k = `${cambios()}:${stock.v}`;
  if (cache.borr?.k !== k) cache.borr = { k, s: conStock(armar(0)) };
  return cache.borr.s;
}

export const hayCambios = () => cambios() > Number(ultimaPublicacion()?.cambios ?? -1);

// ─── volcado de las tablas de contenido (para restaurar) ───
const TABLAS = ['categorias', 'productos', 'producto_categorias', 'tallas', 'variantes', 'variante_fotos', 'banners', 'menu', 'paginas'] as const;
const AJUSTES_CONTENIDO = ['tienda', 'textos', 'secciones', 'tema', 'marca', 'plantillas', 'seo'];

function volcar() {
  const d: Record<string, Record<string, unknown>[]> = {};
  for (const t of TABLAS) d[t] = todos(`SELECT * FROM ${t}`).map((f) => ({ ...f }));
  d.ajustes = todos('SELECT * FROM ajustes').filter((a) => AJUSTES_CONTENIDO.includes(a.clave)).map((f) => ({ ...f }));
  return d;
}
const huella = (datos: string, tablas: string) => createHash('sha256').update(datos).update('\n').update(tablas).digest('hex');

export function publicar(adminId: number | null, nota = '') {
  return tx(() => {
    const id = Number(uno('SELECT COALESCE(MAX(id), 0) + 1 AS n FROM publicaciones')!.n);
    const datos = JSON.stringify(armar(id));
    const tablas = JSON.stringify(volcar());
    correr(
      'INSERT INTO publicaciones (id, fecha, admin_id, nota, cambios, datos, tablas, sha256) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      ahora(),
      adminId,
      nota.slice(0, 200),
      cambios(),
      datos,
      tablas,
      huella(datos, tablas),
    );
    // se guardan las últimas 60 publicaciones
    correr('DELETE FROM publicaciones WHERE id <= ?', id - 60);
    registrar(adminId, 'publicar', 'sitio', String(id), nota ? `Publicó: ${nota}` : 'Publicó los cambios');
    return id;
  });
}

/** Fotos que usa una copia de tablas (para no borrarlas mientras exista la copia). */
export function fotosDeTablas(tablas: Record<string, Record<string, any>[]>) {
  const ids = new Set<string>();
  for (const f of tablas.variante_fotos ?? []) ids.add(f.foto_id);
  for (const v of tablas.variantes ?? []) if (v.sinfondo) ids.add(v.sinfondo);
  for (const b of tablas.banners ?? []) if (b.foto_id) ids.add(b.foto_id);
  const marca = (tablas.ajustes ?? []).find((a) => a.clave === 'marca');
  if (marca) {
    const m = json<Record<string, string | null>>(marca.valor, {});
    for (const k of ['logo', 'icono', 'og']) if (m[k]) ids.add(m[k]!);
  }
  return ids;
}

/** Copia una publicación anterior al borrador. El inventario y los pedidos no se tocan. */
export function restaurar(pubId: number, adminId: number) {
  const fila = uno('SELECT * FROM publicaciones WHERE id = ?', pubId);
  if (!fila) throw new Error('Esa publicación no existe.');
  if (huella(fila.datos, fila.tablas) !== fila.sha256) throw new Error('La copia de esa publicación está dañada: no se restauró.');
  const tablas = JSON.parse(fila.tablas) as Record<string, Record<string, any>[]>;
  const faltan = [...fotosDeTablas(tablas)].filter((id) => !uno('SELECT 1 FROM fotos WHERE id = ?', id));
  if (faltan.length) throw new Error(`Faltan ${faltan.length} fotos de esa publicación (se borraron de forma definitiva).`);

  tx(() => {
    const existencias = todos('SELECT * FROM existencias');
    for (const t of [...TABLAS].reverse()) correr(`DELETE FROM ${t}`);
    for (const t of TABLAS) {
      for (const f of tablas[t] ?? []) {
        const cols = Object.keys(f);
        correr(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => f[c]));
      }
    }
    for (const a of tablas.ajustes ?? []) ponAjuste(a.clave, JSON.parse(a.valor), true);
    // inventario: se conserva para las variantes que siguen existiendo
    for (const e of existencias)
      if (uno('SELECT 1 FROM variantes WHERE id = ?', e.variante_id))
        correr('INSERT OR IGNORE INTO existencias (variante_id, talla, cantidad) VALUES (?, ?, ?)', e.variante_id, e.talla, e.cantidad);
    for (const id of fotosDeTablas(tablas)) correr('UPDATE fotos SET borrada = 0 WHERE id = ?', id);
    tocar();
    registrar(adminId, 'restaurar', 'sitio', String(pubId), `Restauró al borrador la publicación #${pubId}`);
  });
  limpiarCaches();
}
