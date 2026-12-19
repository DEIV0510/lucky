# LUCKY STORE — tienda en línea con panel de administración

Calle 9 #10-79, Barrio Centro, Zarzal, Valle del Cauca, Colombia.
Catálogo con ficha por producto, pedido y cierre por WhatsApp, y un **panel propio en `/admin/`**
para editar productos y fotos sin tocar código. Dos líneas: **Hombre** (jeans con precio y tallas,
al pedido, más prendas por consulta) y **Mujer** (prendas que se consultan por WhatsApp).

> La marca es una sola: **LUCKY STORE** (nunca «Lucky Womens»). Todos los jeans valen $150.000; lo
> demás va sin precio.

> **Ramas:**
> - `main`: lo que está en vivo en Vercel (https://luckystore-zarzal.vercel.app), con el panel en
>   `/admin/`. Cada push a `main` publica una versión nueva del código.
> - `datos`: el borrador de la versión anterior del panel (cuando guardaba en GitHub). Ya no se usa:
>   su contenido es la semilla `contenido/borrador.json`.
> - `admin`: versión anterior con base de datos en disco, para un hosting con Node.js (Hostinger).

GitHub es solo el repositorio del código. El panel, los datos y las fotos viven en el mismo
proyecto de Vercel: **no hace falta ningún token de GitHub**.

## Cómo funciona

```
              ┌──────────────────── Vercel ─────────────────────┐
visitante ──▶ │ tienda: páginas del servidor guardadas en caché │
              │ (ISR, 10 min; «Publicar» las renueva al momento) │
              │ /admin/: función del servidor, nunca en caché    │
              └──────────────────────┬──────────────────────────┘
                                     │ TURSO_DATABASE_URL + TURSO_AUTH_TOKEN
                                     ▼        (los pone Vercel al conectar la base)
              Turso «lucky-panel» (Vercel Marketplace)
                panel.borrador  ← cada «Guardar» del panel
                panel.sitio     ← «Publicar»: lo que ve el cliente
                archivos        ← las fotos subidas (AVIF + WebP)
```

- **Astro 7**, TypeScript, sin frameworks de interfaz, `@astrojs/vercel` (Node 24).
- **Tienda**: una sola ruta del servidor (`src/pages/[...ruta].astro`) arma cada página con lo
  publicado en la base. Vercel guarda cada página en caché (ISR) y «Publicar» le pide renovar
  todas las páginas de la tienda: el cliente ve el cambio al momento, sin volver a compilar.
  Si la base no hubiera recibido nada todavía, la tienda usa `contenido/sitio.json`.
- **Panel**: carga el borrador en una base **SQLite en memoria** (`node:sqlite`), aplica el
  cambio y lo guarda de vuelta en Turso con control de versión: si dos equipos guardan a la vez,
  uno recibe «Otro cambio se guardó al mismo tiempo» y nada se pierde en silencio.
- **Fotos**: el navegador las achica (Vercel acepta hasta 4,5 MB por envío) y las sube de a una;
  el servidor revisa el contenido real y las vuelve a generar con `sharp` (AVIF + WebP en varios
  tamaños, nombre aleatorio) y las guarda en la base. Sin publicar solo se ven con sesión
  (`/admin/media/`); publicadas salen por `/media/` con caché de un año (el nombre cambia si la
  foto cambia).
- La primera vez que el panel abre, la base se llena con `contenido/borrador.json` (el catálogo
  actual).
- Fuente, scripts y estilos propios (ningún CDN).

```
src/pages/[...ruta].astro ← la tienda (lee lo publicado de la base)
src/vistas/               ← las páginas de la tienda (tienda y vista previa)
src/pages/admin/          ← el panel
src/middleware.ts         ← sesión, CSRF, origen, cabeceras, CSP y /media/
src/server/               ← sesiones, borrador, almacén (Turso), fotos, publicación
scripts/admin.mjs         ← configurar el acceso al panel en Vercel (npm run admin:vercel)
scripts/cabeceras.mjs     ← rutas y cabeceras de Vercel (después de compilar)
contenido/borrador.json   ← semilla del borrador (solo la primera vez)
contenido/sitio.json      ← respaldo de lo publicado si la base está vacía
```

## Poner el panel en marcha (una sola vez)

La base de datos ya está conectada al proyecto en Vercel. Falta tu acceso:

```bash
npm run admin:vercel
```

El usuario del panel es fijo: **`lucky`**. El asistente pide solo la contraseña (oculta), guarda
en Vercel, solo para producción, `ADMIN_USUARIO`, `ADMIN_CLAVE_HASH` (hash scrypt, nunca la contraseña) y `SESION_SECRETO` (al
azar), vuelve a publicar la tienda y comprueba que el panel abra. Nada queda en archivos. Si la
terminal no tiene la CLI de Vercel, la usa por `npx` y te pide entrar a Vercel una vez.

Entrar: `https://luckystore-zarzal.vercel.app/admin/`. La sesión dura 8 horas y se cierra sola
tras 2 horas sin usar el panel.

¿Olvidaste la contraseña? Corre otra vez `npm run admin:vercel` (cierra todas las sesiones).

## El panel

> **Encendidas: Productos e Imágenes** (pedido del dueño, 18-dic-2026), más Publicar, Vista previa
> y Contraseña. Las demás secciones están hechas pero apagadas: no salen en el menú y su URL lleva
> a Productos (los envíos a ellas dan 404). Para encender una: `activa: true` en
> `src/server/secciones.ts`.

| Sección | Qué hace |
|---|---|
| Productos | Crear, editar, duplicar, borrar; estado (borrador, publicado, oculto, archivado); precio, referencia, tallas, categorías, SEO propio; colores con sus fotos (frente, espalda, lado, detalle) y foto sin fondo para la portada |
| Imágenes | Biblioteca: subir, buscar, texto alternativo, reemplazar, papelera y recuperar, liberar espacio |
| Publicar | Pone en vivo lo que está en borrador; la tienda cambia al momento |
| Vista previa | La tienda tal como quedará, con las fotos sin publicar (solo con sesión) |
| Contraseña | Cambiar contraseña, cerrar las sesiones de otros equipos |

## En tu equipo

Requiere **Node.js 24**.

```bash
npm install
npm run dev        # http://localhost:5720
npm run check      # tipos + compilación
```

Para probar el panel: `.env` con `ADMIN_USUARIO`, `ADMIN_CLAVE_HASH` (de `npm run admin:hash`),
`SESION_SECRETO` y uno de estos almacenes:
- `TURSO_DATABASE_URL=file:./prueba.db`: una base Turso local en un archivo (igual a la de Vercel).
- `ALMACEN=carpeta` con `DATA_DIR` y `SITIO_DIR`: borrador y fotos en carpetas.

Luego `npm run build && npm start`.

## Seguridad

Implementado:
- Contraseña con **scrypt** (N=32768, sal aleatoria), solo como hash en las variables de Vercel.
  Si se cambia en el panel, el hash nuevo se guarda cifrado (AES-256-GCM) en el borrador.
- Sesión en cookie firmada (HMAC-SHA256): `HttpOnly`, `SameSite=Strict`, `Secure`, prefijo
  `__Host-`. Vence a las 8 h o tras 2 h sin uso; «cerrar las de otros equipos» las invalida.
- **Fuerza bruta:** bloqueo de 15 minutos tras 5 intentos fallidos por IP (y 10 por usuario en
  una hora), en la memoria de cada instancia; mismo tiempo de respuesta exista o no el usuario.
- **CSRF:** token por sesión en cada formulario + verificación de origen en todo envío.
- Todas las rutas `/admin/` se revisan en el servidor y nunca pasan por la caché: sin sesión
  redirigen a entrar; los envíos sin sesión o sin token dan 403. Métodos distintos de GET, HEAD y
  POST dan 405; la tienda solo acepta GET y HEAD.
- **XSS:** plantillas que escapan todo; CSP estricta con huellas sha256 (sin `unsafe-inline`) en la
  tienda y en el panel, `frame-ancestors 'none'`, HSTS.
- **Subidas:** solo JPEG, PNG, WebP y AVIF por su contenido real; sin SVG ni HTML; se vuelven a
  generar con `sharp` (se pierden metadatos y contenido escondido); nombres aleatorios. `/media/`
  solo entrega fotos que están en lo publicado.
- Las claves de la base las pone Vercel como variables del servidor; nunca llegan al navegador
  ni al repositorio. La clave que renueva la caché se crea al azar en cada compilación.
- Errores técnicos nunca se muestran; `/admin/` fuera de Google (robots + noindex).

Ojo:
- Activar 2FA en GitHub y en Vercel.
- El plan gratis de Turso alcanza de sobra para esta tienda; si algún día se llena, el panel
  avisa que no pudo guardar (no se pierde lo ya guardado).
- Ningún sistema es invulnerable: mantener las dependencias al día.

## Pruebas hechas (19-dic-2026, rama `turso`)

Con Playwright + Chrome sobre la compilación, con una base Turso local y con carpetas:
- Contraseña mala → «incorrectos»; correcta → Productos; cookie `HttpOnly` y `Strict`;
  6.º intento → bloqueado; salir; cookie alterada → pide entrar.
- Editar producto → queda en la base; subir 2 fotos (una de 22 MB → llega achicada a 3 MB);
  rechaza SVG; vista previa con el borrador y sus fotos; la tienda no cambia hasta publicar y una
  foto sin publicar no sale por `/media/` (404).
- Publicar → la página del producto muestra el cambio al momento; sus fotos salen por `/media/`
  con caché de un año; CSP sin `unsafe-inline` en la tienda.
- CSRF sin token o alterado → 403; envío desde otro sitio → 403; foto sin publicar sin sesión → 404.
- Cerrar las sesiones de otros equipos; cambiar contraseña (la vieja deja de servir; no queda en
  texto en el borrador).
- Dos instancias con la misma base: una instancia nueva trae las fotos de la base; un cambio en
  una se ve en la otra; un guardado hecho sobre una versión vieja se rechaza y no pisa nada.
- `astro check`: 0 errores.
