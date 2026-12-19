// Arma los datos de la tienda desde el borrador y los publica.
// Lo publicado vive en la base de datos: la tienda lo muestra al momento (ver publicado.ts y revalidar.ts).
import { uno, todos, tx, cambios, ahora, meta, ponMeta } from './db';
import { ajuste } from './ajustes';
import { registrar } from './auditoria';
import { almacen } from './almacen';
import { ARCHIVO_MEDIA, basesUsadas } from './nombres';
import { publicado, cargarPublicado } from './publicado';
import { revalidar, rutasDe } from './revalidar';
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

// ─── inventario (si se activa, queda fijo en cada publicación) ───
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

/** Lo que ve el público: lo publicado cuando se armó esta versión de la tienda. */
export { publicado };

/** Vista previa para el administrador: el borrador tal cual está. */
const C = globalThis as unknown as { __luckyBorr?: { k: string; s: Sitio } };
export function borrador(): Sitio {
  const k = `${cambios()}|${meta('pub_n') ?? ''}`;
  if (C.__luckyBorr?.k !== k) C.__luckyBorr = { k, s: conStock(armar(0)) };
  return C.__luckyBorr.s;
}
export const olvidarBorrador = () => void (C.__luckyBorr = undefined);

export function ultimaPublicacion() {
  const fecha = meta('pub_fecha');
  if (!fecha) return undefined;
  return { id: Number(meta('pub_n') || 0), fecha, cambios: Number(meta('pub_cambios') || 0), commit: meta('pub_commit') || '', nota: meta('pub_nota') || '' };
}
export const hayCambios = () => cambios() > Number(meta('pub_cambios') ?? -1);

export { basesUsadas };

/**
 * Publica el borrador: lo deja en la base como lo publicado y renueva al momento las páginas de la tienda.
 */
export async function publicar(adminId: number | null, nota = '') {
  const antes = await cargarPublicado().catch(() => publicado());
  const n = Number(meta('pub_n') || 0) + 1;
  const nuevo = conStock(armar(n));
  const texto = JSON.stringify(nuevo, null, 1) + '\n';
  const usadas = basesUsadas(texto);
  const archivos = [...(await almacen().listarFotos()).keys()].filter((f) => {
    const m = ARCHIVO_MEDIA.exec(f);
    return !!m && usadas.has(`${m[1]}-v${m[2]}`);
  });
  const conArchivo = new Set(archivos.map((f) => f.replace(/-[^-]+$/, '')));
  const sinArchivo = [...usadas].filter((b) => !conArchivo.has(b));
  if (sinArchivo.length) throw new Error(`Faltan los archivos de ${sinArchivo.length} fotos. No se publicó nada.`);
  const commit = await almacen().publicar(texto, archivos, `Tienda: publicación #${n}${nota ? ' · ' + nota : ''}`);
  tx(() => {
    ponMeta('pub_n', String(n));
    ponMeta('pub_cambios', String(cambios()));
    ponMeta('pub_fecha', ahora());
    ponMeta('pub_commit', commit);
    ponMeta('pub_nota', nota.slice(0, 200));
    registrar(adminId, 'publicar', 'sitio', String(n), nota ? `Publicó: ${nota}` : 'Publicó los cambios');
  });
  await cargarPublicado().catch(() => {});
  // también las direcciones que dejaron de existir, para que muestren «no encontrada»
  const r = await revalidar([...rutasDe(nuevo), ...rutasDe(antes)]);
  return { id: n, ...r };
}
