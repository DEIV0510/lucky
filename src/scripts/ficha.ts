// Ficha de producto: color (con URL ?color=), talla, cantidad, agregar y comprar ahora.
import { productos, precio } from '../data/productos';
import { pedido, MAX_Q } from './pedido';
import { abrePedidoEnNombre } from './pedido-ui';
import { $, $$, cambiaFoto, grupoRadio, vuela } from './util';
import { nombreVista, type Vista } from '../lib/imagenes';

const raiz = $('[data-ficha]');
const p = productos.find((x) => x.slug === raiz?.dataset.ficha);

if (raiz && p) {
  let v = p.variantes[0];
  let q = 1;
  const form = $<HTMLFormElement>('[data-ficha-form]', raiz)!;
  const tallas = $('[data-ficha-tallas]', raiz)!;
  const aviso = $('[data-ficha-aviso]', raiz)!;
  const qOut = $('[data-q]', raiz)!;
  const qMenos = $<HTMLButtonElement>('[data-q-menos]', raiz)!;
  const qMas = $<HTMLButtonElement>('[data-q-mas]', raiz)!;
  const fotos = $$<HTMLPictureElement>('[data-galeria] picture', raiz);
  // la galería dice qué vistas tiene cada foto (las fichas con modelo traen «detalle» en vez de «lado»)
  const vistas = fotos.map((pic) => pic.dataset.tipo as Vista);

  const pintaQ = () => {
    qOut.textContent = String(q);
    qMenos.disabled = q <= 1;
    qMas.disabled = q >= MAX_Q;
  };
  qMenos.addEventListener('click', () => {
    q = Math.max(1, q - 1);
    pintaQ();
  });
  qMas.addEventListener('click', () => {
    q = Math.min(MAX_Q, q + 1);
    pintaQ();
  });
  pintaQ();

  let inicio = true;
  const grupo = $('[role="radiogroup"]', raiz);
  const elige = grupo
    ? grupoRadio(grupo, (b) => {
        const nueva = p.variantes.find((x) => x.color === b.dataset.color);
        if (!nueva || nueva === v) return;
        v = nueva;
        $('[data-ficha-color]', raiz)!.textContent = v.nombre;
        const alt = (k: number) => `${p.nombre} ${p.ref} color ${v.nombre.toLowerCase()}, ${nombreVista[vistas[k]]}`;
        if (inicio) fotos.forEach((pic, k) => cambiaFoto(pic, v.foto, vistas[k], alt(k), false));
        else fotos.forEach((pic, k) => setTimeout(() => cambiaFoto(pic, v.foto, vistas[k], alt(k)), k * 90));
        const u = new URL(location.href);
        if (v === p.variantes[0]) u.searchParams.delete('color');
        else u.searchParams.set('color', v.color);
        history.replaceState(history.state, '', u);
        document.title = document.title.replace(/^[^|]+/, `${p.nombre} ${v.nombre} Ref. ${p.ref} · ${precio(p.precio)} `);
      })
    : null;

  // color pedido en la URL (enlaces desde el catálogo o compartidos)
  const pedidoUrl = new URLSearchParams(location.search).get('color');
  if (pedidoUrl && elige && p.variantes.some((x) => x.color === pedidoUrl)) elige(pedidoUrl);
  inicio = false;

  tallas.addEventListener('change', () => {
    aviso.textContent = '';
    tallas.classList.remove('falta');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const accion = (e.submitter as HTMLButtonElement | null)?.value ?? 'agregar';
    const t = form.querySelector<HTMLInputElement>('input[name="talla"]:checked');
    if (!t) {
      aviso.textContent = 'Elige tu talla.';
      tallas.classList.add('falta');
      tallas.querySelector('input')?.focus();
      return;
    }
    pedido.agregar(p.slug, v.color, Number(t.value), q);
    if (accion === 'comprar') abrePedidoEnNombre();
    else if (e.submitter) await vuela(e.submitter);
  });
}
