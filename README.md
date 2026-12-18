# LUCKY STORE — tienda en línea con panel de administración

Calle 9 #10-79, Barrio Centro, Zarzal, Valle del Cauca, Colombia.
Catálogo con ficha por producto, pedido y cierre por WhatsApp, y un **panel propio en `/admin/`**
para editar todo sin tocar código. Dos líneas: **Hombre** (jeans con precio y tallas, al pedido,
más prendas por consulta) y **Mujer** (prendas que se consultan por WhatsApp).

> La marca es una sola: **LUCKY STORE** (nunca «Lucky Womens»). Todos los jeans valen $150.000; lo
> demás va sin precio.

> **Ramas:** `main` es la versión estática que está en vivo en Vercel
> (https://luckystore-zarzal.vercel.app). La rama `admin` es esta versión con servidor, base de
> datos y panel: necesita un hosting con Node.js (Vercel no sirve para guardar datos en disco), por
> eso aquí `vercel.json` apaga los despliegues automáticos.

## Cómo está hecho

- **Astro 7** con servidor Node (`@astrojs/node`), TypeScript, sin frameworks de interfaz.
- **SQLite** de Node (`node:sqlite`, sin servicios externos): un archivo `lucky.db`.
- **Fotos** en el disco del propio servidor, optimizadas con `sharp` (AVIF + WebP en varios
  tamaños). Nada de Cloudinary, Firebase, Supabase, Shopify ni CMS externos.
- Fuente, scripts y estilos propios (ningún CDN).

```
servidor.mjs          ← arranque en producción (npm start)
scripts/admin.mjs     ← crear el administrador / cambiar la contraseña desde la consola
src/middleware.ts     ← sesión, CSRF, origen, cabeceras y CSP, caché de páginas
src/server/           ← base de datos, sesiones, fotos, pedidos, publicaciones, copias
src/pages/admin/      ← las 17 secciones del panel
src/pages/            ← la tienda (lee lo publicado)
src/data/             ← solo para la PRIMERA carga de la base (después manda el panel)
```

## Dónde quedan los datos

Todo en la carpeta `DATA_DIR` (por defecto `./datos`, ignorada por git y fuera de la carpeta
pública):

```
datos/
  lucky.db      ← productos, pedidos, inventario, textos, menús, banners, páginas, historial, cuentas
  fotos/        ← fotos subidas (nombres aleatorios generados por el servidor)
  respaldos/    ← copias de seguridad .tar.gz
  tmp/          ← temporales
```

Las fotos originales del sitio (`public/catalogo`, `public/img`) siguen en el código. Actualizar el
código **no borra** `DATA_DIR`: en el servidor ponla en una carpeta aparte (ej.
`/home/usuario/lucky-datos`) para que un nuevo despliegue nunca la toque.

La primera vez que arranca, si la base está vacía, copia lo que tenía la tienda (`src/data`) y lo
publica. Desde ahí, todo se edita en el panel.

## Poner en marcha

Requiere **Node.js 22.13 o más nuevo**.

```bash
npm install
npm run build
cp .env.example .env          # y llenar SITE_URL, DATA_DIR, PORT…
npm run admin:crear           # pide usuario y contraseña (no se ven al escribir)
npm start                     # http://localhost:4321  →  panel en /admin/
```

En desarrollo: `npm run dev` (http://localhost:5720). `npm run check` = tipos + compilación.

### Crear el administrador

No hay registro público ni contraseña por defecto. Dos formas:

1. **Consola del servidor** (recomendado): `npm run admin:crear`. Pide usuario y contraseña
   (mínimo 12 caracteres con letras y números o símbolos, o una frase de 20+). Si ya existe un
   administrador, no deja crear otro.
2. **Variables de entorno** (si el hosting no da consola): genera el hash en tu equipo con
   `npm run admin:hash` y pon `ADMIN_USUARIO` y `ADMIN_CLAVE_HASH` en las variables del hosting.
   Al arrancar se crea la cuenta (solo si no hay ninguna). Después se pueden quitar.

¿Olvidaste la contraseña? En el servidor: `npm run admin:clave` (cierra todas las sesiones).

### Entrar

`https://tudominio.com/admin/` → usuario y contraseña. La sesión dura 8 horas (se cambia en
Configuración) y se cierra sola tras 2 horas sin usar el panel. «Salir» arriba a la derecha.

## El panel

> **Por ahora solo están encendidas Productos e Imágenes** (pedido del dueño, 18-dic-2026), más
> publicar, vista previa y «Contraseña». Las demás secciones están hechas pero apagadas: no salen
> en el menú y su URL lleva a Productos (los envíos a ellas dan 404 en el servidor). Para
> encender una: `activa: true` en `src/server/secciones.ts`. Las copias automáticas diarias
> siguen corriendo aunque la sección esté apagada.

Todas las secciones disponibles:

| Sección | Qué hace |
|---|---|
| Resumen | Pedidos nuevos, tallas agotadas, productos que no salen y por qué, accesos fallidos, actividad |
| Productos | Crear, editar, duplicar, borrar; estado (borrador, publicado, oculto, archivado); precio, referencia, tallas, categorías, SEO propio; colores con sus fotos (frente, espalda, lado, detalle) y foto sin fondo para la portada |
| Inventario | Unidades por color y talla (opcional por producto); las tallas en 0 salen como agotadas; historial de movimientos |
| Imágenes | Biblioteca: subir, buscar, texto alternativo, reemplazar, papelera y recuperar, liberar espacio |
| Página principal | Orden y visibilidad de secciones, textos y jeans de la portada, textos de Colección, Mujer, La tienda, Hombre, ficha y 404 |
| Banners | Aviso en la barra superior o bloques en la portada, con foto, botón y fechas de inicio y fin |
| Diseño e identidad | Logo, ícono, imagen para compartir, colores y tipografía |
| Menús | Menú principal y pie de página |
| Pedidos | Los pedidos enviados por WhatsApp desde la web: estados (nuevo, confirmado, entregado, cancelado), nota interna, CSV. Confirmar descuenta inventario; cancelar lo devuelve |
| Información comercial | Nombre, WhatsApp, teléfono, correo, redes, dirección, mapa y horario |
| WhatsApp | Saludo y cierre del mensaje del pedido, inicio de la consulta, botón flotante y «Comprar ahora» |
| SEO | Títulos y descripciones de Inicio, Hombre y Mujer; permitir o no que Google indexe |
| Páginas y políticas | Privacidad, términos, cambios, envíos, preguntas frecuentes y las que quieras crear |
| Seguridad | Cambiar contraseña, sesiones abiertas (cerrar una o todas), últimos intentos de acceso |
| Historial | Quién cambió qué y cuándo; volver a cualquier versión publicada |
| Copias de seguridad | Crear, revisar, descargar, subir y restaurar |
| Configuración | Guardar pedidos, copias automáticas, duración de la sesión, datos del sistema |

**Borrador y publicación:** lo que se edita queda en borrador. «Vista previa» muestra la tienda
tal como quedará (solo a ti); «Publicar cambios» la pone en vivo. Cada publicación se guarda
(las últimas 60) y desde Historial se puede volver a cualquiera. El inventario, los pedidos y la
configuración se aplican al instante (no necesitan publicarse).

## Copias de seguridad

- **Automática** una vez al día (se guardan las últimas 14; se cambia en Configuración).
- **Manual**: Copias de seguridad → «Crear copia». Cada copia es un `.tar.gz` con la base completa
  y todas las fotos subidas, más un manifiesto con la huella SHA-256 de cada archivo.
- **Descargar**: solo con sesión iniciada (las copias no están en la carpeta pública).
  Descarga una de vez en cuando y guárdala fuera del servidor.
- **Restaurar**: se revisa la copia completa antes de tocar nada, se guarda una copia de lo actual
  («Antes de restaurar») y si algo falla a mitad se vuelve a lo que había. La contraseña y las
  sesiones de ahora se conservan.
- **Subir**: una copia descargada antes se puede subir (se revisa entera) y restaurar.

## Publicar en un hosting con Node.js (ej. Hostinger)

1. Crear la aplicación Node.js apuntando a este repositorio (rama `admin`), comando de
   compilación `npm run build`, comando de inicio `npm start`.
2. Variables de entorno (ver `.env.example`): `SITE_URL=https://tudominio.com`,
   `DATA_DIR=` una carpeta fuera del código, `TRUST_PROXY=1` (el hosting pone un proxy delante),
   `PORT` si el hosting lo pide.
3. Crear el administrador (consola: `npm run admin:crear`, o `ADMIN_USUARIO` + `ADMIN_CLAVE_HASH`).
4. Activar HTTPS en el dominio. Con `SITE_URL` en https las cookies son `Secure` y `__Host-`.

## Seguridad

Implementado:
- Contraseña con **scrypt** (N=32768, sal aleatoria); nunca se guarda ni se registra en texto.
- Sesión en el servidor: cookie `HttpOnly`, `SameSite=Strict`, `Secure` + prefijo `__Host-` con
  HTTPS; en la base solo se guarda el hash del token. Vence a las 8 h o tras 2 h sin uso.
- **Fuerza bruta:** bloqueo de 15 minutos tras 5 intentos fallidos por IP (y 10 por usuario en
  una hora); mismo tiempo de respuesta exista o no el usuario.
- **CSRF:** token por sesión en cada formulario + verificación de origen en todo envío.
- Todas las rutas `/admin/` se revisan en el servidor (no basta con esconder botones): sin sesión,
  redirigen a entrar; los envíos sin sesión o sin token dan 403. Métodos distintos de GET, HEAD y
  POST dan 405. Tamaño máximo por envío.
- **SQL:** solo consultas parametrizadas; transacciones; claves foráneas y restricciones.
- **XSS:** las plantillas escapan todo; las páginas editables usan un formato mínimo (sin HTML) y
  solo aceptan enlaces del sitio, https, mailto y tel. CSP estricta con huellas sha256 (sin
  `unsafe-inline`), `frame-ancestors 'none'`.
- **Subidas:** se revisa el contenido real del archivo (no la extensión): solo JPEG, PNG, WebP y
  AVIF; sin SVG ni HTML; máximo 15 MB; se vuelven a generar con `sharp` (se pierden metadatos y
  cualquier contenido escondido); nombres aleatorios; sin rutas (`..`) posibles.
- **Pedidos:** el servidor recalcula productos, precios y existencias con lo publicado; lo que
  mande el navegador no cambia precios. Límite de 15 pedidos cada 10 minutos por IP.
- Historial de todas las acciones del panel (quién, qué, cuándo, IP).
- Errores técnicos nunca se muestran (solo un mensaje genérico); `/admin/` y `/api/` fuera de
  Google (robots + noindex).
- `npm audit`: 5 avisos moderados en `css-what` (dependencia de `svgo`, que Astro usa al compilar);
  no afecta al servidor porque nunca procesa selectores CSS de visitantes. Se resolverá al
  actualizar Astro.

Pendiente o externo:
- Activar 2FA en GitHub y en el hosting.
- Guardar copias fuera del servidor (descargarlas) de vez en cuando.
- Ningún sistema es invulnerable: mantener Node y las dependencias al día.

## Pruebas hechas (18-dic-2026, rama `admin`)

Con Playwright + Chrome sobre `npm run build` + `node servidor.mjs` y una base de prueba:
- Sin sesión: las 26 rutas del panel redirigen a entrar; variantes de URL (`/Admin/`, `//`,
  `%2e%2e`, `%61dmin`) no dejan pasar; POST sin sesión, sin origen o de otro origen → 403;
  PUT/DELETE/PATCH → 405; la base, `.env`, el código y las copias no se pueden descargar.
- Login: contraseña mala → 401; correcto → vuelve a la página pedida; cookie HttpOnly + Strict;
  6.º intento fallido → bloqueado (ni con la clave correcta); sesión vencida, inactiva o con
  cookie inventada → pide entrar; en la base la contraseña queda como hash scrypt.
- CSRF: POST con sesión pero sin token o con token falso → 403.
- Las 24 pantallas del panel cargan; editar producto, subir foto a un color, rechazar SVG, HTML
  disfrazado de JPG y JPG falso; biblioteca; publicar y ver el cambio en la tienda; el borrador
  no se ve en público pero sí en vista previa; volver a una versión publicada.
- Banner en la barra, horario, mensaje de WhatsApp y página de preguntas frecuentes (con
  `<script>` y enlace `javascript:` neutralizados) publicados y visibles.
- Inventario y movimientos; pedido real desde la web → aparece en el panel → confirmado; CSV.
- Copias: crear, revisar, descargar, restaurar (deshace lo posterior y la sesión sigue), rechazar
  un archivo falso, subir una copia real.
- Cambiar contraseña (con la actual mala → error), salir, la clave vieja ya no sirve, la nueva sí.
- Tras reiniciar el servidor todo sigue (productos, banners, horario, páginas, fotos subidas).
- Móvil 390 px sin desborde; sin errores de consola salvo los 401/403/400 provocados a propósito.
- `astro check`: 0 errores.
