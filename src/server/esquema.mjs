// Esquema de la base de datos del panel (SQLite, node:sqlite).
// Lo usan el servidor (src/server/db.ts) y la consola de administración (scripts/admin.mjs).
//
// REGLA: las migraciones solo se AGREGAN al final. Nunca se edita ni se borra una que ya
// corrió en producción: cada una corre una sola vez, dentro de una transacción, y queda
// anotada en meta.esquema. Ninguna borra datos existentes.

export const MIGRACIONES = [
  // 1 · estructura inicial
  `
  CREATE TABLE IF NOT EXISTS meta (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );

  CREATE TABLE admins (
    id INTEGER PRIMARY KEY,
    usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,
    hash TEXT NOT NULL,
    creado TEXT NOT NULL,
    clave_cambiada TEXT NOT NULL,
    ultimo_acceso TEXT,
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
  );

  CREATE TABLE sesiones (
    id TEXT PRIMARY KEY,               -- sha256 del token de la cookie (el token nunca se guarda)
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    csrf TEXT NOT NULL,
    creada TEXT NOT NULL,
    vista TEXT NOT NULL,
    expira TEXT NOT NULL,
    ip TEXT NOT NULL DEFAULT '',
    agente TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX sesiones_admin ON sesiones(admin_id);
  CREATE INDEX sesiones_expira ON sesiones(expira);

  CREATE TABLE intentos (
    id INTEGER PRIMARY KEY,
    ip TEXT NOT NULL,
    usuario TEXT NOT NULL DEFAULT '',
    ok INTEGER NOT NULL CHECK (ok IN (0, 1)),
    fecha TEXT NOT NULL
  );
  CREATE INDEX intentos_ip_fecha ON intentos(ip, fecha);
  CREATE INDEX intentos_fecha ON intentos(fecha);

  CREATE TABLE limites (
    clave TEXT PRIMARY KEY,
    n INTEGER NOT NULL,
    desde TEXT NOT NULL
  );

  CREATE TABLE ajustes (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL                -- JSON
  );

  CREATE TABLE fotos (
    id TEXT PRIMARY KEY,
    origen TEXT NOT NULL CHECK (origen IN ('fija', 'subida')),
    base TEXT NOT NULL,                -- prefijo de la URL: base + '-' + ancho + '.avif'
    w INTEGER NOT NULL CHECK (w > 0),
    h INTEGER NOT NULL CHECK (h > 0),
    avif TEXT NOT NULL,                -- JSON: anchos disponibles en AVIF
    webp TEXT NOT NULL,                -- JSON: anchos disponibles en WebP
    og TEXT,                           -- JPEG para compartir (opcional)
    alt TEXT NOT NULL DEFAULT '',
    archivo TEXT NOT NULL DEFAULT '',  -- nombre original (solo informativo, saneado)
    bytes INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT NOT NULL DEFAULT '',
    alfa INTEGER NOT NULL DEFAULT 0 CHECK (alfa IN (0, 1)),
    version INTEGER NOT NULL DEFAULT 1,
    borrada INTEGER NOT NULL DEFAULT 0 CHECK (borrada IN (0, 1)),  -- en la papelera (archivos en papelera/)
    creada TEXT NOT NULL
  );
  CREATE INDEX fotos_origen ON fotos(origen, borrada, creada);
  CREATE INDEX fotos_sha ON fotos(sha256);

  CREATE TABLE categorias (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    singular TEXT NOT NULL,
    intro TEXT NOT NULL DEFAULT '',
    orden INTEGER NOT NULL DEFAULT 0,
    visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
    seo_titulo TEXT NOT NULL DEFAULT '',
    seo_descripcion TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE productos (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('pedido', 'consulta')),
    linea TEXT NOT NULL CHECK (linea IN ('hombre', 'mujer')),
    ref TEXT NOT NULL UNIQUE,
    fit TEXT NOT NULL DEFAULT '',
    resumen TEXT NOT NULL DEFAULT '',
    precio INTEGER CHECK (precio IS NULL OR precio >= 0),
    precio_parcial INTEGER NOT NULL DEFAULT 0 CHECK (precio_parcial IN (0, 1)),
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'publicado', 'oculto', 'archivado')),
    orden INTEGER NOT NULL DEFAULT 0,
    controlar_stock INTEGER NOT NULL DEFAULT 0 CHECK (controlar_stock IN (0, 1)),
    seo_titulo TEXT NOT NULL DEFAULT '',
    seo_descripcion TEXT NOT NULL DEFAULT '',
    creado TEXT NOT NULL,
    actualizado TEXT NOT NULL
  );
  CREATE INDEX productos_estado ON productos(estado, tipo, linea, orden);

  CREATE TABLE producto_categorias (
    producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
    orden INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (producto_id, categoria_id)
  );
  CREATE INDEX producto_categorias_cat ON producto_categorias(categoria_id);

  CREATE TABLE tallas (
    id INTEGER PRIMARY KEY,
    producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    talla TEXT NOT NULL,
    orden INTEGER NOT NULL DEFAULT 0,
    UNIQUE (producto_id, talla)
  );

  CREATE TABLE variantes (
    id INTEGER PRIMARY KEY,
    producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL,               -- id para la URL (?color=negro)
    swatch TEXT NOT NULL DEFAULT '',
    sinfondo TEXT REFERENCES fotos(id) ON DELETE SET NULL,
    orden INTEGER NOT NULL DEFAULT 0,
    UNIQUE (producto_id, color)
  );
  CREATE INDEX variantes_producto ON variantes(producto_id, orden);

  CREATE TABLE variante_fotos (
    variante_id INTEGER NOT NULL REFERENCES variantes(id) ON DELETE CASCADE,
    foto_id TEXT NOT NULL REFERENCES fotos(id) ON DELETE RESTRICT,
    vista TEXT NOT NULL DEFAULT '' CHECK (vista IN ('', 'frente', 'espalda', 'lado', 'detalle')),
    orden INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (variante_id, foto_id)
  );
  CREATE INDEX variante_fotos_foto ON variante_fotos(foto_id);

  CREATE TABLE existencias (
    variante_id INTEGER NOT NULL REFERENCES variantes(id) ON DELETE CASCADE,
    talla TEXT NOT NULL,
    cantidad INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
    PRIMARY KEY (variante_id, talla)
  );

  CREATE TABLE movimientos (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    producto_id INTEGER,
    variante_id INTEGER,
    descripcion TEXT NOT NULL,         -- «Relax Fit 063 · Negro · 32» (queda aunque se borre el producto)
    talla TEXT NOT NULL,
    cambio INTEGER NOT NULL,
    queda INTEGER NOT NULL,
    motivo TEXT NOT NULL,
    pedido_id INTEGER,
    admin_id INTEGER
  );
  CREATE INDEX movimientos_fecha ON movimientos(fecha);

  CREATE TABLE pedidos (
    id INTEGER PRIMARY KEY,
    codigo TEXT NOT NULL UNIQUE,       -- el que va en el mensaje de WhatsApp
    fecha TEXT NOT NULL,
    cliente TEXT NOT NULL,
    lineas TEXT NOT NULL,              -- JSON con lo que pidió (precio del momento)
    total INTEGER NOT NULL,
    estado TEXT NOT NULL DEFAULT 'nuevo' CHECK (estado IN ('nuevo', 'confirmado', 'entregado', 'cancelado')),
    nota TEXT NOT NULL DEFAULT '',
    descontado INTEGER NOT NULL DEFAULT 0 CHECK (descontado IN (0, 1)),
    actualizado TEXT NOT NULL
  );
  CREATE INDEX pedidos_fecha ON pedidos(fecha);
  CREATE INDEX pedidos_estado ON pedidos(estado);

  CREATE TABLE banners (
    id INTEGER PRIMARY KEY,
    titulo TEXT NOT NULL DEFAULT '',
    texto TEXT NOT NULL DEFAULT '',
    boton TEXT NOT NULL DEFAULT '',
    enlace TEXT NOT NULL DEFAULT '',
    foto_id TEXT REFERENCES fotos(id) ON DELETE SET NULL,
    posicion TEXT NOT NULL DEFAULT 'barra' CHECK (posicion IN ('barra', 'portada')),
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    desde TEXT NOT NULL DEFAULT '',
    hasta TEXT NOT NULL DEFAULT '',
    orden INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE menu (
    id INTEGER PRIMARY KEY,
    zona TEXT NOT NULL DEFAULT 'principal' CHECK (zona IN ('principal', 'pie')),
    texto TEXT NOT NULL,
    href TEXT NOT NULL,
    ancla TEXT NOT NULL DEFAULT '',    -- sección de la portada que lo marca al bajar
    seccion TEXT NOT NULL DEFAULT '',  -- página que lo marca como actual (hombre / mujer)
    orden INTEGER NOT NULL DEFAULT 0,
    visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1))
  );

  CREATE TABLE paginas (
    slug TEXT PRIMARY KEY,
    titulo TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    contenido TEXT NOT NULL DEFAULT '',
    visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
    en_pie INTEGER NOT NULL DEFAULT 1 CHECK (en_pie IN (0, 1)),
    orden INTEGER NOT NULL DEFAULT 0,
    actualizado TEXT NOT NULL
  );

  CREATE TABLE publicaciones (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    admin_id INTEGER,
    nota TEXT NOT NULL DEFAULT '',
    cambios INTEGER NOT NULL DEFAULT 0, -- contador meta.cambios al publicar
    datos TEXT NOT NULL,               -- lo publicado, listo para la tienda (JSON)
    tablas TEXT NOT NULL,              -- copia de las tablas de contenido, para restaurar (JSON)
    sha256 TEXT NOT NULL
  );

  CREATE TABLE auditoria (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    admin_id INTEGER,
    usuario TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT '',
    accion TEXT NOT NULL,
    entidad TEXT NOT NULL,
    entidad_id TEXT NOT NULL DEFAULT '',
    resumen TEXT NOT NULL,
    detalle TEXT                       -- JSON con antes / después
  );
  CREATE INDEX auditoria_fecha ON auditoria(fecha);
  `,
];

export const VERSION_ESQUEMA = MIGRACIONES.length;

/** Aplica las migraciones pendientes. `db` es un DatabaseSync de node:sqlite. */
export function migrar(db) {
  db.exec('CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)');
  const fila = db.prepare("SELECT valor FROM meta WHERE clave = 'esquema'").get();
  const actual = fila ? Number(fila.valor) : 0;
  if (actual > MIGRACIONES.length) {
    throw new Error(`La base es de una versión más nueva (${actual}) que este programa (${MIGRACIONES.length}).`);
  }
  for (let i = actual; i < MIGRACIONES.length; i++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(MIGRACIONES[i]);
      db.prepare("INSERT INTO meta (clave, valor) VALUES ('esquema', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(String(i + 1));
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}

/** Abre la base con las opciones de seguridad e integridad. */
export function preparar(db) {
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA trusted_schema = OFF');
  migrar(db);
}
