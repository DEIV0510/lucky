# LUCKY STORE — tienda en línea

Calle 9 #10-79, Barrio Centro, Zarzal, Valle del Cauca, Colombia.
Tienda estática (sin servidor ni base de datos) con catálogo, ficha por producto, pedido
y cierre por WhatsApp. Dos líneas: **Hombre** (11 referencias de jean con precio y tallas, al
pedido) y **Mujer** (240 prendas que se consultan por WhatsApp), más 13 prendas
sueltas de hombre por consulta.

> La marca es una sola: **LUCKY STORE**. La línea de mujer se llama «Mujer» (no «Lucky Womens»: ese
> nombre y su Instagram venían en una captura del material y no son de la tienda).

## Qué tiene

- **Pantalla de carga** con el logo original, trébol que florece, nombre letra a letra y barra
  de carga real (fuentes + fotos del hero). Solo en la primera visita de la sesión, nunca con
  movimiento reducido o ahorro de datos. Sale abriendo un trébol que deja ver la tienda.
- **Hero** con tres jeans reales sin fondo, trébol del logo detrás, notas de referencia y precio,
  profundidad con el puntero y al hacer scroll.
- **Catálogo de jeans** (11 referencias, todas a $150.000 desde el 9-dic-2026: Relax Fit TikTok 063/074/075, Baggy Extra Cargo 069/070,
  Skate Fit 072/073/083/024, Super Baggy Doha 084, Trendy Fit 064) con cambio de color
  en la tarjeta (la foto cambia con un barrido) y **compra rápida** (color, talla, cantidad).
- **Ficha por producto** (`/coleccion/<slug>/`): frente, espalda y lado de cada tono; color en
  la URL (`?color=negro`) para compartir; agregar al pedido o comprar ahora.
- **Pedido**: agregar, quitar, cantidades (1–20), subtotal por línea y total, nombre del cliente
  y botón **Continuar a WhatsApp** con el mensaje armado (cliente, producto, referencia, color,
  talla, cantidad, precio unitario, subtotal y total). Se guarda en el navegador.
- **Ángulos**: riel con todas las vistas de espalda y lado.
- **Mujer** (`/mujer/`, `/mujer/<categoría>/`): vestidos, conjuntos, jeans, pantalones,
  shorts, faldas y tops. Cada prenda tiene su ficha (`/prenda/<slug>/`) con todas sus fotos,
  código (M-NNN), colores cuando los hay y botón **Preguntar por WhatsApp** con el nombre, el
  código, el color y el enlace. **Solo los jeans tienen precio** ($150.000, `PRECIO_JEAN` en
  `scripts/catalogo.config.mjs`; en fotos de conjunto se muestra «Jean $150.000» y lo demás se
  pregunta). Lo demás va sin precio y ninguna prenda tiene tallas publicadas. Nombres = descripción de lo que se ve en la foto.
- **Hombre** (`/hombre/`): los 11 jeans + «Más prendas» (camisetas, camisas, buzos, chaquetas;
  código H-NNN, por consulta).
- **La tienda**: recorrido real en video (se carga solo al verse) + dirección + Cómo llegar.
- Transición entre páginas con el trébol (Chrome/Edge/Safari recientes), menú móvil que se abre
  con el trébol, indicador de secciones, barra de pedido y WhatsApp flotantes en móvil.
- Políticas: privacidad, términos, cambios y devoluciones (con datos editables).

## Tecnología

Astro 7 (salida estática) + TypeScript sin frameworks de interfaz. Una sola fuente variable
autoalojada (Archivo, ancho 62–100): condensada para titulares y a ancho normal para texto y
rótulos (cifras tabulares; la mono anterior hacía que el 0 se leyera como 8). Fotos AVIF + WebP con
`srcset`. Cero dependencias en el navegador.

```
src/data/tienda.ts      ← WhatsApp, redes, horario, dirección, mapa   (EDITABLE)
src/data/productos.ts   ← jeans: nombre, ref, precio, tallas, tonos      (EDITABLE)
scripts/catalogo.config.mjs ← ropa de mujer y prendas de hombre por consulta: nombre,
                          categorías, fotos, recortes y colores        (EDITABLE)
src/data/catalogo.json  ← lo genera npm run catalogo (no editar a mano)
src/data/menu.ts        ← enlaces del menú
src/data/politicas.ts   ← pagos, envíos, cambios, devoluciones, garantía (EDITABLE)
src/components/         ← Hero, Coleccion, ProductoCard, Angulos, Tienda, Pedido, CompraRapida…
src/scripts/            ← pedido (estado), pedido-ui, compra-rapida, ficha, sitio, util
scripts/                ← imágenes, video, fuentes, seguridad (CSP), servidor local, enlaces
```

## Datos pendientes (no se inventaron)

| Dato | Dónde | Mientras esté vacío |
|---|---|---|
| TikTok / Facebook | `src/data/tienda.ts` | No aparecen |
| Horario | `src/data/tienda.ts` → `horario` | No aparece |
| Correo | `src/data/tienda.ts` → `correo` | No aparece |
| Pagos, envíos, cambios, devoluciones, garantía | `src/data/politicas.ts` | La página dice que se confirma por WhatsApp |
| Dominio | variable `SITE_URL` (o `astro.config.mjs`) | Usa `https://luckystore-zarzal.vercel.app` en canonical, Open Graph y sitemap |
| Disponibilidad por talla | — | No se publica: «se confirma por WhatsApp» |
| Precio de lo que no es jean y tallas de la ropa de mujer y prendas sueltas de hombre | — (no venían en el material) | Botón «Preguntar por WhatsApp» |

Ojo con el mapa: buscando solo «Calle 9 #10-79, Zarzal», Google marca otro punto. Los botones
usan el identificador de la ficha «Lucky Store» de Google Maps (`TIENDA.mapa.placeId`).

## Correr en local

```bash
npm install
npm run dev        # http://localhost:5720 (desarrollo)
npm run build      # compila a dist/ y regenera vercel.json con la CSP
npm run preview    # http://localhost:5721 (dist/ con las cabeceras reales)
npm run check      # tipos + compilación + enlaces rotos
```

Material original (no va al repositorio): copiar la carpeta `LUCKY` del cliente a `_material/` y
correr `npm run images` (fotos de los jeans), `npm run catalogo` (ropa de mujer y prendas de
hombre por consulta; lee `_material/dic/`), `npm run video` (requiere ffmpeg) y `npm run fonts`.

### Fotos del envío del 7-dic-2026 (`_material/dic/`)

298 fotos únicas (se quitaron los duplicados exactos; `mapa.json` guarda el nombre original).
001–023 son fichas de los jeans (`npm run images`); el resto va al catálogo de consulta
(`npm run catalogo`), que recorta y separa collages, quita bordes y exporta AVIF 360/540/720 +
WebP 540 + un JPEG para la vista previa del enlace. Revisar `.cache/hoja-catalogo-*.jpg`.

- Quedaron fuera a propósito: 098 y 188 (capturas de pantalla de Instagram) y 137, 138, 171,
  177, 276, 280 (la misma foto que otra ya usada).
- Limpiezas: logo del fabricante tapado en 139 (sobre fondo blanco), marcas de agua de esquina
  recortadas en 053, 275, 283 y 287, texto e ilustraciones fuera en 052, 109, 110 y 194, trébol
  fuera en 136, tomas repetidas de collage fuera en 061, 145 y 298.
- Las fotos de los jeans 024, 064 y 075 salen de fichas pequeñas: llegan a 400 px de ancho.
- `npm run catalogo` avisa si alguna foto 024–298 queda sin usar y sin motivo.

### Agregar un producto

1. Poner la ficha (foto del catálogo) en `_material/` y sumarla en `scripts/imagenes.config.mjs`.
2. `npm run images` → revisar `.cache/hoja-productos.jpg`.
3. Agregar la entrada en `src/data/productos.ts` (nombre, ref, precio, tallas, tonos).
4. `npm run build`.

## Publicar (Vercel)

**En vivo desde el 1-dic-2026:** https://luckystore-zarzal.vercel.app — proyecto Vercel
`luckystore-zarzal` conectado a `DEIV0510/lucky`: **cada push a `main` publica**.
(`lucky-store.vercel.app` es de otra persona; no usarlo.) `vercel.json` fija Astro,
`npm run build` y la salida `dist/`, además de HTTPS estricto, CSP y caché.

Dominio propio (cuando exista): Project → Settings → Domains, y cambiar la variable de entorno
`SITE_URL` (Production) al dominio nuevo + un despliegue nuevo para que canonical, Open Graph
y sitemap lo usen.

Hosting recomendado: **Vercel** (gratis para este tamaño, HTTPS automático, CDN, mitigación DDoS
incluida). Alternativa equivalente: Cloudflare Pages. Dominio sugerido: `.com.co` o `.co`
(registro local) o `.com`. Si se pone Cloudflare delante de Vercel: DNS en modo «solo DNS»
(nube gris) o seguir la guía de Vercel para proxy; el WAF de Cloudflare se puede sumar.

## Seguridad

Implementado:
- Sitio 100 % estático: sin servidor, base de datos, panel ni formularios que envíen datos a
  un servidor → no hay superficie para inyección SQL, CSRF, robo de sesiones ni fuerza bruta.
- `Content-Security-Policy` estricta: solo recursos propios; scripts y estilos en línea por
  huella sha256 (sin `unsafe-inline`), `frame-ancestors 'none'`, `object-src 'none'`,
  `upgrade-insecure-requests`. Se regenera sola en cada `npm run build`.
- HSTS 2 años, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Permissions-Policy` (cámara, micrófono, ubicación, pagos bloqueados), COOP,
  `Cross-Origin-Resource-Policy` en fotos, video y fuentes (nadie las incrusta).
- XSS: los datos del usuario (nombre, pedido) nunca se insertan como HTML (solo `textContent`).
- Validación: el nombre se limpia (caracteres de control e invisibles fuera, 60 máx.) y solo
  acepta letras; el pedido guardado en el navegador se valida contra el catálogo al leerlo
  (producto, color y talla deben existir; cantidad 1–20; máx. 30 líneas).
- Enlaces externos con `rel="noopener noreferrer"`. Sin claves ni secretos en el código.
- `npm audit`: 0 vulnerabilidades (29-nov-2026).

Externo / pendiente:
- Rate limiting y protección anti-bots: no aplica sin formularios ni API; la capa de Vercel
  absorbe tráfico abusivo. Si se agrega un formulario o API, añadir límite por IP y captcha.
- Respaldo: el código vive en GitHub (`DEIV0510/lucky`) y Vercel guarda cada despliegue
  (se puede volver a uno anterior en un clic). Guardar aparte el material original (`LUCKY`).
- Activar 2FA en GitHub y Vercel.
- Ningún sitio es invulnerable: revisar dependencias con `npm audit` antes de cada cambio grande.

## Pruebas hechas (9-dic-2026, fotos nuevas: 11 jeans + ropa de mujer)

- Playwright + Chrome sobre `dist/`: los 11 jeans (color, talla, agregar al pedido, fotos de la
  ficha), las 262 páginas nuevas (Hombre, Mujer, 7 categorías y 253 fichas) con todas sus fotos
  cargadas, un solo h1 y enlace de WhatsApp correcto; sin desborde a 360 px; sin errores de
  consola ni respuestas 4xx.
- `astro check` 0 errores · 278 páginas · 0 enlaces rotos.
- Lighthouse móvil: `/mujer/` 98 · 100 · 100 · 100 (LCP 2,4 s, CLS 0); ficha de prenda
  99 · 100 · 100 · 100 (LCP 2,0 s, CLS 0).

### 1-dic-2026 (ajuste de rótulos, hero y zonas táctiles)

- 76 pruebas de punta a punta (Playwright + Chrome) sobre `dist/` con las cabeceras de
  `vercel.json`: 8 páginas (404 incluida) con todas sus imágenes, precios y tallas de las 3
  referencias, 6 tonos con su foto, compra rápida, ficha con color en la URL, pedido (subtotal
  $290.000 → subir/bajar cantidad → quitar → $210.000), nombre vacío / con código, mensaje de
  WhatsApp completo, almacenamiento manipulado, móvil 390 px (sin desborde, dos columnas,
  menú, barra de pedido, zonas táctiles ≥ 40 px), pantalla de carga (2,3 s, no se repite en la
  sesión, no aparece con movimiento reducido), sin errores de consola ni de CSP.
- `astro check` 0 errores · 0 enlaces rotos · `npm audit` 0 vulnerabilidades.
- Lighthouse (local): portada móvil 97 · 100 · 100 · 100 (LCP 2,6 s en 4G lenta simulada,
  CLS 0, TBT 0); ficha móvil 100 · 100 · 100 · 100; escritorio 100 · 100 · 100 · 100.

### Anteriores (29-nov-2026)

- 54 pruebas de punta a punta (Playwright + Chrome): pantalla de carga, imágenes, precios,
  variantes, tallas, compra rápida, ficha con color en URL, pedido (cálculos, quitar,
  cantidades), nombre inválido / con código, mensaje de WhatsApp, almacenamiento manipulado,
  menú móvil, barra de pedido, video, sin desborde a 320 y 390 px, sin errores de consola ni
  violaciones de CSP.
- `astro check` sin errores · 0 enlaces rotos · `npm audit` limpio.
- Lighthouse (local, sin CDN): portada móvil 96 · 100 · 100 · 100 (LCP 2,7 s simulado en 4G
  lenta, CLS 0); portada escritorio 100 · 100 · 100 · 100; fichas móvil 100 · 100 · 100 · 100.
