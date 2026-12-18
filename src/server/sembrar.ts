// Primera carga de la base: copia TODO lo que hoy tiene la tienda (src/data) a las tablas.
// Corre una sola vez (meta.sembrado). Si la base ya tiene datos, no toca nada.
import type { DatabaseSync } from 'node:sqlite';
import { productos } from '../data/productos';
import imagenes from '../data/imagenes.json';
import catalogo from '../data/catalogo.json';
import { TIENDA } from '../data/tienda';
import { menu } from '../data/menu';
import { POLITICAS, SIN_DEFINIR } from '../data/politicas';
import { DEFECTOS } from './ajustes';

const VISTAS = ['frente', 'espalda', 'lado', 'detalle'] as const;
const slugColor = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'color';

function paginas() {
  const t = TIENDA;
  const d = t.direccion;
  const parrafos = (l: string[]) => (l.length ? l.join('\n\n') : SIN_DEFINIR);
  return [
    {
      slug: 'privacidad',
      titulo: 'Política de privacidad',
      descripcion: 'Cómo trata LUCKY STORE los datos de quienes visitan su tienda en línea y hacen pedidos por WhatsApp.',
      actualizado: '2026-12-18',
      contenido: `Esta página explica qué datos usa el sitio de ${t.nombre} (${d.calle}, ${d.barrio}, ${d.ciudad}, ${d.departamento}, ${d.pais}) y para qué.

## Qué guardamos
- El sitio no usa cookies de publicidad ni herramientas de analítica.
- Los productos que agregas a tu pedido y el nombre que escribes se guardan en tu propio navegador (almacenamiento local), para que no los pierdas si cierras la página. Puedes borrarlos cuando quieras con «Vaciar pedido» o limpiando los datos del sitio en tu navegador.
- Cuando tocas «Continuar a WhatsApp», el servidor de la tienda guarda tu nombre, los productos, las tallas, las cantidades, el total y un código de pedido. Sirve para preparar tu pedido y llevar el inventario. Con el pedido no se guarda tu teléfono ni tu dirección de internet.

## Cuando envías tu pedido
Al tocar «Continuar a WhatsApp», el sitio abre WhatsApp con un mensaje ya escrito con tu nombre, el código del pedido y los productos elegidos. El mensaje solo se envía si tú lo mandas desde WhatsApp. A partir de ahí, la conversación se rige también por las condiciones y la política de privacidad de WhatsApp.

Esos datos sirven para responder tu pedido: confirmar disponibilidad y acordar el pago y la entrega.

## Tus derechos
De acuerdo con la Ley 1581 de 2012 de protección de datos personales en Colombia, puedes pedir que consultemos, actualicemos o eliminemos los datos que nos hayas enviado. Escríbenos por WhatsApp o acércate a la tienda en ${d.calle}, ${d.ciudad}.

## Servicios externos
- «Cómo llegar» abre Google Maps en otra pestaña.
- Los enlaces a redes sociales y a WhatsApp abren esos servicios, que tienen sus propias políticas.`,
    },
    {
      slug: 'terminos',
      titulo: 'Términos y condiciones',
      descripcion: 'Condiciones de uso de la tienda en línea de LUCKY STORE y cómo funcionan los pedidos por WhatsApp.',
      actualizado: '2026-11-29',
      contenido: `Estos términos aplican al uso de este sitio de ${t.nombre}, tienda ubicada en ${d.calle}, ${d.barrio}, ${d.ciudad}, ${d.departamento}.

## Cómo funciona un pedido
- En este sitio eliges producto, color, talla y cantidad. No se cobra nada en la página.
- Al continuar, tu pedido se envía como mensaje de WhatsApp a la tienda.
- La compra queda en firme solo cuando la tienda confirma por WhatsApp la disponibilidad de la talla y el color y acuerdan pago y entrega.

## Precios
Los precios están en pesos colombianos (COP) y son los publicados en el sitio el día de tu pedido.

## Fotos
Las fotos muestran cada referencia y tono. El color puede verse un poco distinto según la pantalla de cada dispositivo.

## Medios de pago
${parrafos(POLITICAS.pagos)}

## Envíos y entregas
${parrafos(POLITICAS.envios)}

## Garantía
${parrafos(POLITICAS.garantia)}

## Cambios y devoluciones
Consulta la página de [cambios y devoluciones](/cambios-y-devoluciones/).

## Datos personales
Consulta la [política de privacidad](/privacidad/).`,
    },
    {
      slug: 'cambios-y-devoluciones',
      titulo: 'Cambios y devoluciones',
      descripcion: 'Condiciones de cambios y devoluciones de LUCKY STORE, Zarzal.',
      actualizado: '2026-11-29',
      contenido: `## Cambios
${POLITICAS.cambios.length ? POLITICAS.cambios.join('\n\n') : `Las condiciones de cambio de talla o referencia se informan al confirmar tu pedido. ${SIN_DEFINIR}`}

## Devoluciones
${parrafos(POLITICAS.devoluciones)}

## En tienda
También puedes acercarte a ${t.nombre} en ${d.calle}, ${d.barrio}, ${d.ciudad}.`,
    },
  ];
}

export function sembrar(db: DatabaseSync) {
  if (db.prepare("SELECT valor FROM meta WHERE clave = 'sembrado'").get()) return false;
  const ahora = new Date().toISOString();
  const run = (sql: string, ...p: (string | number | null)[]) => db.prepare(sql).run(...p);

  db.exec('BEGIN IMMEDIATE');
  try {
    // ─── ajustes ───
    const tienda = {
      ...DEFECTOS.tienda,
      nombre: TIENDA.nombre,
      lema: TIENDA.lema,
      whatsapp: TIENDA.whatsapp,
      instagram: TIENDA.instagram,
      tiktok: TIENDA.tiktok,
      facebook: TIENDA.facebook,
      correo: TIENDA.correo,
      direccion: { ...TIENDA.direccion },
      mapa: { ...TIENDA.mapa },
      horario: [...TIENDA.horario],
    };
    const textos = structuredClone(DEFECTOS.textos);
    textos.tienda.titulo2 = `en ${TIENDA.direccion.ciudad}`;
    const ajustes: Record<string, unknown> = {
      tienda,
      textos,
      secciones: DEFECTOS.secciones,
      tema: DEFECTOS.tema,
      marca: { ...DEFECTOS.marca, logo: 'logo' },
      plantillas: DEFECTOS.plantillas,
      seo: DEFECTOS.seo,
      config: DEFECTOS.config,
    };
    for (const [k, v] of Object.entries(ajustes)) run('INSERT INTO ajustes (clave, valor) VALUES (?, ?)', k, JSON.stringify(v));

    // ─── fotos que ya están en el sitio (public/) ───
    const foto = (id: string, base: string, w: number, h: number, avif: number[], webp: number[], og: string | null, alfa = 0) =>
      run(
        `INSERT INTO fotos (id, origen, base, w, h, avif, webp, og, alfa, creada) VALUES (?, 'fija', ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        base,
        w,
        h,
        JSON.stringify(avif),
        JSON.stringify(webp),
        og,
        alfa,
        ahora,
      );
    foto('logo', '/img/logo', imagenes.logo.w, imagenes.logo.h, imagenes.logo.anchos, imagenes.logo.anchos, null, 1);

    type Medidas = { w: number; h: number; anchos: number[] };
    const fotosJeans = imagenes.productos as unknown as Record<string, { swatch: string; vistas: Partial<Record<(typeof VISTAS)[number], Medidas>>; sinfondo: Medidas }>;
    for (const [id, f] of Object.entries(fotosJeans)) {
      for (const v of VISTAS) {
        const m = f.vistas[v];
        if (m) foto(`${id}-${v}`, `/img/p/${id}-${v}`, m.w, m.h, m.anchos, m.anchos, v === 'frente' ? `/img/p/${id}-${v}-${m.anchos.includes(640) ? 640 : m.anchos.at(-1)}.webp` : null);
      }
      foto(`${id}-sinfondo`, `/img/p/${id}-sinfondo`, f.sinfondo.w, f.sinfondo.h, f.sinfondo.anchos, f.sinfondo.anchos, null, 1);
    }
    for (const p of catalogo.prendas) {
      p.fotos.forEach((f, i) => foto(`c-${f.id}`, `/catalogo/${f.id}`, f.w, f.h, f.anchos, [f.webp], i === 0 ? p.og : null));
    }

    // ─── categorías ───
    const idCat = new Map<string, number>();
    Object.entries(catalogo.categorias as Record<string, { nombre: string; singular: string; intro: string }>).forEach(([slug, c], i) => {
      const r = run('INSERT INTO categorias (slug, nombre, singular, intro, orden) VALUES (?, ?, ?, ?, ?)', slug, c.nombre, c.singular, c.intro, i);
      idCat.set(slug, Number(r.lastInsertRowid));
    });

    // ─── jeans con pedido ───
    productos.forEach((p, i) => {
      const r = run(
        `INSERT INTO productos (slug, nombre, tipo, linea, ref, fit, resumen, precio, estado, orden, creado, actualizado)
         VALUES (?, ?, 'pedido', 'hombre', ?, ?, ?, ?, 'publicado', ?, ?, ?)`,
        p.slug,
        p.nombre,
        p.ref,
        p.fit,
        p.resumen,
        p.precio,
        i,
        ahora,
        ahora,
      );
      const pid = Number(r.lastInsertRowid);
      p.tallas.forEach((t, k) => run('INSERT INTO tallas (producto_id, talla, orden) VALUES (?, ?, ?)', pid, String(t), k));
      p.variantes.forEach((v, k) => {
        const f = fotosJeans[v.foto];
        const rv = run(
          'INSERT INTO variantes (producto_id, nombre, color, swatch, sinfondo, orden) VALUES (?, ?, ?, ?, ?, ?)',
          pid,
          v.nombre,
          v.color,
          f.swatch,
          `${v.foto}-sinfondo`,
          k,
        );
        const vid = Number(rv.lastInsertRowid);
        VISTAS.forEach((vista, o) => {
          if (f.vistas[vista]) run('INSERT INTO variante_fotos (variante_id, foto_id, vista, orden) VALUES (?, ?, ?, ?)', vid, `${v.foto}-${vista}`, vista, o);
        });
      });
    });

    // ─── catálogo de consulta (mujer y prendas sueltas de hombre) ───
    const base = productos.length;
    (catalogo.prendas as { codigo: string; linea: string; slug: string; nombre: string; cats: string[]; fotos: { id: string }[]; colores?: { nombre: string; desde: number; hasta: number }[]; precio?: number; soloJean?: boolean }[]).forEach((p, i) => {
      const r = run(
        `INSERT INTO productos (slug, nombre, tipo, linea, ref, precio, precio_parcial, estado, orden, creado, actualizado)
         VALUES (?, ?, 'consulta', ?, ?, ?, ?, 'publicado', ?, ?, ?)`,
        p.slug,
        p.nombre,
        p.linea,
        p.codigo,
        p.precio ?? null,
        p.soloJean ? 1 : 0,
        base + i,
        ahora,
        ahora,
      );
      const pid = Number(r.lastInsertRowid);
      p.cats.forEach((c, k) => {
        const cid = idCat.get(c);
        if (cid) run('INSERT INTO producto_categorias (producto_id, categoria_id, orden) VALUES (?, ?, ?)', pid, cid, k);
      });
      const grupos = p.colores?.length ? p.colores : [{ nombre: '', desde: 0, hasta: p.fotos.length }];
      const usados = new Set<string>();
      grupos.forEach((g, k) => {
        let color = g.nombre ? slugColor(g.nombre) : 'unico';
        while (usados.has(color)) color += '-2';
        usados.add(color);
        const rv = run('INSERT INTO variantes (producto_id, nombre, color, orden) VALUES (?, ?, ?, ?)', pid, g.nombre, color, k);
        const vid = Number(rv.lastInsertRowid);
        p.fotos.slice(g.desde, g.hasta).forEach((f, o) => run("INSERT INTO variante_fotos (variante_id, foto_id, vista, orden) VALUES (?, ?, '', ?)", vid, `c-${f.id}`, o));
      });
    });

    // ─── menús ───
    menu.forEach((m, i) =>
      run("INSERT INTO menu (zona, texto, href, ancla, seccion, orden) VALUES ('principal', ?, ?, ?, ?, ?)", m.texto, m.href, m.id, m.seccion ?? '', i),
    );
    [
      ['Inicio', '/'],
      ['Hombre', '/hombre/'],
      ['Mujer', '/mujer/'],
      ['Ángulos', '/#angulos'],
      ['La tienda', '/#tienda'],
    ].forEach(([t, h], i) => run("INSERT INTO menu (zona, texto, href, orden) VALUES ('pie', ?, ?, ?)", t, h, i));

    // ─── páginas ───
    paginas().forEach((p, i) =>
      run(
        'INSERT INTO paginas (slug, titulo, descripcion, contenido, visible, en_pie, orden, actualizado) VALUES (?, ?, ?, ?, 1, 1, ?, ?)',
        p.slug,
        p.titulo,
        p.descripcion,
        p.contenido,
        i,
        p.actualizado,
      ),
    );
    // páginas nuevas, vacías y ocultas: la tienda las llena y las muestra cuando quiera (nada inventado)
    run("INSERT INTO paginas (slug, titulo, descripcion, contenido, visible, en_pie, orden, actualizado) VALUES ('preguntas-frecuentes', 'Preguntas frecuentes', '', '', 0, 1, 3, ?)", ahora.slice(0, 10));
    run("INSERT INTO paginas (slug, titulo, descripcion, contenido, visible, en_pie, orden, actualizado) VALUES ('envios', 'Envíos', '', '', 0, 1, 4, ?)", ahora.slice(0, 10));

    run("INSERT INTO meta (clave, valor) VALUES ('sembrado', ?)", ahora);
    run("INSERT INTO meta (clave, valor) VALUES ('cambios', '1') ON CONFLICT(clave) DO UPDATE SET valor = '1'");
    db.exec('COMMIT');
    return true;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
