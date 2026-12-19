# LUCKY STORE — tienda en línea con panel de administración

Calle 9 #10-79, Barrio Centro, Zarzal, Valle del Cauca, Colombia.
Catálogo con ficha por producto, pedido y cierre por WhatsApp, y un **panel propio en `/admin/`**
para editar productos y fotos sin tocar código. Dos líneas: **Hombre** (jeans con precio y tallas,
al pedido, más prendas por consulta) y **Mujer** (prendas que se consultan por WhatsApp).

> La marca es una sola: **LUCKY STORE** (nunca «Lucky Womens»). Todos los jeans valen $150.000; lo
> demás va sin precio.

> **Ramas:**
> - `main`: lo que está en vivo en Vercel (https://luckystore-zarzal.vercel.app), con el panel en
>   `/admin/`. Cada push a `main` (y cada «Publicar» del panel) publica la tienda.
> - `vercel`: la rama donde se armó esta versión (ya está en `main`).
> - `datos`: el borrador del panel (`borrador.json` y `fotos/`). La escribe el panel; Vercel no la publica.
> - `admin`: versión anterior con base de datos en disco, para un hosting con Node.js (Hostinger).

## Cómo funciona

```
              ┌──────────── Vercel ─────────────┐
visitante ──▶ │ tienda: páginas estáticas (rápidas) │ ◀── se arman con contenido/sitio.json
              │ /admin/: función del servidor      │
              └──────────────┬──────────────────┘
                             │ token de GitHub (solo este repositorio)
                             ▼
     rama datos:  borrador.json + fotos/   ← cada «Guardar» del panel es un commit
     rama main:   contenido/sitio.json + public/media/   ← «Publicar» hace un commit y
                                                            Vercel vuelve a publicar (1–2 min)
```

- **Astro 7**, TypeScript, sin frameworks de interfaz. La tienda se compila a páginas estáticas;
  solo `/admin/` corre en el servidor (`@astrojs/vercel`, Node 24).
- El panel carga `borrador.json` en una base **SQLite en memoria** (`node:sqlite`), aplica el
  cambio y lo guarda de vuelta en la rama `datos`. Si dos equipos guardan a la vez, uno recibe
  «Otro cambio se guardó al mismo tiempo» y nada se pierde en silencio.
- **Fotos**: el navegador las achica (Vercel acepta hasta 4,5 MB por envío) y las sube de a una;
  el servidor revisa el contenido real y las vuelve a generar con `sharp` (AVIF + WebP en varios
  tamaños, nombre aleatorio). Las fotos sin publicar se ven solo con sesión (`/admin/media/`).
- **Historial y copias**: cada cambio y cada publicación es un commit en GitHub (quién, cuándo,
  qué). Volver atrás = revertir el commit.
- Fuente, scripts y estilos propios (ningún CDN). Sin servicios externos de datos.

```
src/pages/            ← la tienda (lee contenido/sitio.json al compilar)
src/vistas/           ← las mismas páginas, para la vista previa con el borrador
src/pages/admin/      ← el panel
src/middleware.ts     ← sesión, CSRF, origen, cabeceras y CSP del panel
src/server/           ← sesiones, borrador, GitHub, fotos, publicación
scripts/admin.mjs     ← configurar el panel en Vercel (npm run admin:vercel)
scripts/cabeceras.mjs ← cabeceras de seguridad y CSP de la tienda (después de compilar)
contenido/sitio.json  ← lo publicado (lo escribe «Publicar»)
```

## Poner el panel en marcha (una sola vez)

1. **Token de GitHub** (fine-grained): GitHub → Settings → Developer settings → Fine-grained
   tokens → *Generate new token*. Repositorio: solo `DEIV0510/lucky`. Permiso: **Contents: Read
   and write**. Vencimiento: el que quieras (al vencer, el panel avisa y se pone uno nuevo).
2. En esta carpeta, con sesión en Vercel (`vercel login`):
   ```bash
   npm run admin:vercel
   ```
   Pide usuario, contraseña (oculta) y el token (oculto). Guarda en Vercel, solo para
   producción: `ADMIN_USUARIO`, `ADMIN_CLAVE_HASH` (hash scrypt, nunca la contraseña),
   `SESION_SECRETO` (al azar) y `GITHUB_TOKEN`. Nada queda en archivos.
3. Volver a publicar en Vercel (o el próximo push a `main`).

Entrar: `https://luckystore-zarzal.vercel.app/admin/`. La sesión dura 8 horas y se cierra sola
tras 2 horas sin usar el panel.

¿Olvidaste la contraseña? Corre otra vez `npm run admin:vercel` (cierra todas las sesiones).

## El panel

> **Encendidas: Productos e Imágenes** (pedido del dueño, 18-dic-2026), más Publicar, Vista previa
> y Contraseña. Las demás secciones están hechas pero apagadas: no salen en el menú y su URL lleva
> a Productos (los envíos a ellas dan 404). Para encender una: `activa: true` en
> `src/server/secciones.ts`. Pedidos, inventario, historial y copias no están en esta versión
> (necesitan una base de datos viva); el historial y las copias los da GitHub.

| Sección | Qué hace |
|---|---|
| Productos | Crear, editar, duplicar, borrar; estado (borrador, publicado, oculto, archivado); precio, referencia, tallas, categorías, SEO propio; colores con sus fotos (frente, espalda, lado, detalle) y foto sin fondo para la portada |
| Imágenes | Biblioteca: subir, buscar, texto alternativo, reemplazar, papelera y recuperar, liberar espacio |
| Publicar | Pone en vivo lo que está en borrador (Vercel tarda 1–2 minutos) |
| Vista previa | La tienda tal como quedará, con las fotos sin publicar (solo con sesión) |
| Contraseña | Cambiar contraseña, cerrar las sesiones de otros equipos |

## En tu equipo

Requiere **Node.js 24**.

```bash
npm install
npm run dev        # http://localhost:5720 (la tienda)
npm run check      # tipos + compilación
```

Para probar el panel sin tocar GitHub: `.env` con `ALMACEN=carpeta`, `DATA_DIR`, `SITIO_DIR`,
`ADMIN_USUARIO`, `ADMIN_CLAVE_HASH` (de `npm run admin:hash`) y `SESION_SECRETO`; luego
`npm run build && npm start`. `scripts/exportar-base.mjs` pasa una base de la rama `admin` a
`borrador.json` + `contenido/sitio.json`.

## Seguridad

Implementado:
- Contraseña con **scrypt** (N=32768, sal aleatoria), solo como hash en las variables de Vercel.
  Si se cambia en el panel, el hash nuevo se guarda cifrado (AES-256-GCM) en el borrador.
- Sesión en cookie firmada (HMAC-SHA256): `HttpOnly`, `SameSite=Strict`, `Secure`, prefijo
  `__Host-`. Vence a las 8 h o tras 2 h sin uso; «cerrar las de otros equipos» las invalida.
- **Fuerza bruta:** bloqueo de 15 minutos tras 5 intentos fallidos por IP (y 10 por usuario en
  una hora), en la memoria de cada instancia; mismo tiempo de respuesta exista o no el usuario.
- **CSRF:** token por sesión en cada formulario + verificación de origen en todo envío.
- Todas las rutas `/admin/` se revisan en el servidor: sin sesión redirigen a entrar; los envíos
  sin sesión o sin token dan 403. Métodos distintos de GET, HEAD y POST dan 405.
- **XSS:** plantillas que escapan todo; CSP estricta con huellas sha256 (sin `unsafe-inline`) en la
  tienda y en el panel, `frame-ancestors 'none'`, HSTS.
- **Subidas:** solo JPEG, PNG, WebP y AVIF por su contenido real; sin SVG ni HTML; se vuelven a
  generar con `sharp` (se pierden metadatos y contenido escondido); nombres aleatorios.
- El token de GitHub solo vive en Vercel (variable del servidor), limitado a este repositorio.
- Errores técnicos nunca se muestran; `/admin/` fuera de Google (robots + noindex).

Ojo:
- **El repositorio es público**: el borrador (rama `datos`) se puede leer en GitHub antes de
  publicarlo. No contiene contraseñas ni datos de clientes, pero si no quieres que se vea lo que
  aún no publicas, pasa el repositorio a privado (Vercel sigue funcionando igual).
- Activar 2FA en GitHub y en Vercel.
- Ningún sistema es invulnerable: mantener las dependencias al día.

## Pruebas hechas (18-dic-2026, rama `vercel`)

Con Playwright + Chrome sobre la compilación, guardando en carpeta y en GitHub (ramas de prueba
`prueba-datos` y `prueba-sitio`, borradas después):
- Contraseña mala → «incorrectos»; correcta → Productos; cookie `__Host-` con `Secure`,
  `HttpOnly` y `Strict`; 6.º intento → bloqueado; salir; cookie alterada → pide entrar.
- Editar producto → commit en `datos`; subir 2 fotos (una de 22 MB → llega achicada a 3 MB);
  rechaza SVG; vista previa con el borrador y sus fotos; la tienda no cambia hasta publicar.
- Publicar → commit con `contenido/sitio.json` + las fotos usadas en `public/media/`.
- CSRF sin token o alterado → 403; envío desde otro sitio → 403; foto sin publicar sin sesión → 404.
- Cerrar las sesiones de otros equipos; cambiar contraseña (la vieja deja de servir; no queda en
  texto en el borrador).
- Dos instancias a la vez: una instancia nueva trae las fotos de GitHub; un cambio en una se ve en
  la otra; dos guardados al mismo tiempo → uno se guarda y el otro recibe el aviso.
- Móvil 390 px sin desborde. `astro check`: 0 errores.
