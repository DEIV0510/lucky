// Compra rápida desde una tarjeta del catálogo.
import { productos, precio, urlProducto, type Producto, type Variante } from '../data/productos';
import { pedido, MAX_Q } from './pedido';
import { $, $$, abrir, cerrar, preparaDialogo, cambiaFoto, vuela } from './util';
import { srcset, src } from '../lib/imagenes';

export function iniciaCompraRapida() {
  const encontrado = $<HTMLDialogElement>('#compra-rapida');
  if (!encontrado) return;
  const dlg: HTMLDialogElement = encontrado;
  preparaDialogo(dlg);
  const form = $<HTMLFormElement>('[data-rapida-form]', dlg)!;
  const fotoBox = $('[data-rapida-foto]', dlg)!;
  const colores = $('[data-rapida-colores]', dlg)!;
  const tallas = $('[data-rapida-tallas]', dlg)!;
  const aviso = $('[data-rapida-aviso]', dlg)!;
  const qOut = $('[data-q]', dlg)!;
  const qMenos = $<HTMLButtonElement>('[data-q-menos]', dlg)!;
  const qMas = $<HTMLButtonElement>('[data-q-mas]', dlg)!;
  let p: Producto, v: Variante, q = 1, origen: Element | null = null;

  const pintaQ = () => {
    qOut.textContent = String(q);
    qMenos.disabled = q <= 1;
    qMas.disabled = q >= MAX_Q;
  };
  qMenos.addEventListener('click', () => (q = Math.max(1, q - 1), pintaQ()));
  qMas.addEventListener('click', () => (q = Math.min(MAX_Q, q + 1), pintaQ()));

  function eligeColor(nuevo: Variante, animar: boolean) {
    v = nuevo;
    $('[data-rapida-color]', dlg)!.textContent = v.nombre;
    $<HTMLAnchorElement>('[data-rapida-enlace]', dlg)!.href = urlProducto(p, v);
    $$<HTMLButtonElement>('.muestra', colores).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === v.color)));
    const pic = fotoBox.querySelector('picture');
    if (animar) cambiaFoto(pic, v.foto, 'frente', `${p.nombre} ${v.nombre}`);
  }

  function prepara(slug: string, color?: string) {
    p = productos.find((x) => x.slug === slug)!;
    const vv = p.variantes.find((x) => x.color === color) ?? p.variantes[0];
    q = 1;
    pintaQ();
    aviso.textContent = '';
    tallas.classList.remove('falta');
    $('[data-rapida-ref]', dlg)!.textContent = `${p.fit} · Ref. ${p.ref}`;
    $('[data-rapida-nombre]', dlg)!.textContent = p.nombre;
    $('[data-rapida-precio]', dlg)!.textContent = precio(p.precio);

    // foto
    const pic = document.createElement('picture');
    const s = document.createElement('source');
    s.type = 'image/avif';
    s.srcset = srcset(vv.foto, 'frente', 'avif');
    s.sizes = '(min-width: 760px) 380px, 110px';
    const img = document.createElement('img');
    img.srcset = srcset(vv.foto, 'frente', 'webp');
    img.sizes = s.sizes;
    img.src = src(vv.foto, 'frente');
    img.alt = `${p.nombre} ${vv.nombre}`;
    img.width = 2;
    img.height = 3;
    pic.append(s, img);
    fotoBox.replaceChildren(pic);

    // colores
    colores.replaceChildren(
      ...p.variantes.map((x) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `muestra c-${x.foto}`;
        b.dataset.color = x.color;
        b.title = x.nombre;
        b.setAttribute('aria-label', x.nombre);
        b.addEventListener('click', () => x !== v && eligeColor(x, true));
        return b;
      }),
    );
    // tallas
    tallas.replaceChildren(
      ...p.tallas.map((t) => {
        const l = document.createElement('label');
        l.className = 'talla';
        const i = document.createElement('input');
        i.type = 'radio';
        i.name = 'talla-rapida';
        i.value = String(t);
        i.addEventListener('change', () => {
          aviso.textContent = '';
          tallas.classList.remove('falta');
        });
        const sp = document.createElement('span');
        sp.textContent = String(t);
        l.append(i, sp);
        return l;
      }),
    );
    eligeColor(vv, false);
  }

  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-compra-rapida]');
    if (!b) return;
    const tarjeta = b.closest('[data-pc]');
    const color = tarjeta?.querySelector<HTMLElement>('.muestra[aria-checked="true"]')?.dataset.color;
    origen = b;
    prepara(b.dataset.compraRapida!, color);
    abrir(dlg);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = form.querySelector<HTMLInputElement>('input[name="talla-rapida"]:checked');
    if (!t) {
      aviso.textContent = 'Elige tu talla.';
      tallas.classList.add('falta');
      tallas.querySelector('input')?.focus();
      return;
    }
    pedido.agregar(p.slug, v.color, Number(t.value), q);
    cerrar(dlg);
    if (origen) await vuela(origen);
  });
}
