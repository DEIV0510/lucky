// Panel «Tu pedido»: lista, cantidades, total, nombre y salida a WhatsApp.
// Todo se escribe con textContent / atributos: ningún dato del usuario entra como HTML.
import { precio, urlProducto, src, fotoPrincipal } from '../lib/sitio';
import { pedido, mensaje, urlWhatsApp, limpiaNombre, nombreValido, nombreGuardado, guardaNombre, MAX_Q, nuevoCodigo, registrar } from './pedido';
import { $, $$, abrir, preparaDialogo, quieto } from './util';

export function iniciaPedido() {
  const dlg = $<HTMLDialogElement>('#pedido');
  if (!dlg) return;
  preparaDialogo(dlg);
  const lista = $<HTMLUListElement>('[data-pedido-lista]', dlg)!;
  const tpl = $<HTMLTemplateElement>('#tpl-item')!;
  const total = $('[data-pedido-total]', dlg)!;
  const cuenta = $('[data-pedido-cuenta]', dlg)!;
  const form = $<HTMLFormElement>('[data-pedido-form]', dlg)!;
  const nombre = $<HTMLInputElement>('[data-pedido-nombre]', dlg)!;
  const aviso = $('[data-pedido-aviso]', dlg)!;
  const nHd = $('[data-pedido-n]');
  const srHd = $('[data-pedido-sr]');
  const barra = $<HTMLButtonElement>('[data-barra-pedido]');
  const barraN = $('[data-barra-n]');
  const barraT = $('[data-barra-total]');
  let previo = pedido.unidades();

  nombre.value = nombreGuardado();

  function pinta() {
    const det = pedido.detalle();
    const u = pedido.unidades();
    const t = precio(pedido.total());
    dlg!.classList.toggle('lleno', det.length > 0);
    cuenta.textContent = u ? `${u} ${u === 1 ? 'prenda' : 'prendas'}` : '';
    total.textContent = t;
    if (nHd) {
      nHd.textContent = String(u);
      nHd.classList.toggle('lleno', u > 0);
      if (u > previo && !quieto()) {
        nHd.classList.remove('salta');
        void nHd.offsetWidth;
        nHd.classList.add('salta');
      }
    }
    if (srHd) srHd.textContent = u ? `Abrir pedido, ${u} ${u === 1 ? 'prenda' : 'prendas'}, total ${t}` : 'Abrir pedido, sin productos';
    if (barra) {
      barra.hidden = u === 0;
      barraN!.textContent = String(u);
      barraT!.textContent = t;
    }
    previo = u;

    lista.replaceChildren(
      ...det.map((d, i) => {
        const li = tpl.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
        const url = urlProducto(d.p, d.v);
        $$<HTMLAnchorElement>('[data-i-enlace]', li).forEach((a) => (a.href = url));
        const img = $<HTMLImageElement>('[data-i-img]', li)!;
        img.src = src(fotoPrincipal(d.v), 360);
        img.alt = `${d.p.nombre} ${d.v.nombre}`;
        $('[data-i-nombre]', li)!.textContent = d.p.nombre;
        $('[data-i-meta]', li)!.textContent = `Ref. ${d.p.ref} · ${d.v.nombre} · Talla ${d.talla}`;
        $('[data-i-q]', li)!.textContent = String(d.q);
        $('[data-i-precio]', li)!.textContent = precio(d.subtotal);
        const menos = $<HTMLButtonElement>('[data-i-menos]', li)!;
        const mas = $<HTMLButtonElement>('[data-i-mas]', li)!;
        menos.disabled = d.q <= 1;
        mas.disabled = d.q >= MAX_Q;
        menos.addEventListener('click', () => pedido.cantidad(i, d.q - 1));
        mas.addEventListener('click', () => pedido.cantidad(i, d.q + 1));
        const quitar = $<HTMLButtonElement>('[data-i-quitar]', li)!;
        quitar.setAttribute('aria-label', `Quitar ${d.p.nombre} ${d.v.nombre} talla ${d.talla}`);
        quitar.addEventListener('click', () => {
          if (quieto()) return pedido.quitar(i);
          li.classList.add('sale');
          setTimeout(() => pedido.quitar(i), 320);
        });
        return li;
      }),
    );
  }

  pedido.suscribir(pinta);
  pinta();

  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('[data-abrir-pedido]');
    if (!b) return;
    e.preventDefault();
    $$<HTMLDialogElement>('dialog[open]').forEach((d) => d !== dlg && d.close());
    abrir(dlg);
  });

  nombre.addEventListener('input', () => {
    nombre.removeAttribute('aria-invalid');
    aviso.textContent = '';
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!pedido.detalle().length) return;
    const n = limpiaNombre(nombre.value);
    nombre.value = n;
    if (!nombreValido(n)) {
      nombre.setAttribute('aria-invalid', 'true');
      aviso.textContent = n ? 'Escribe tu nombre solo con letras.' : 'Escribe tu nombre para continuar.';
      nombre.focus();
      return;
    }
    guardaNombre(n);
    const codigo = nuevoCodigo();
    registrar(n, codigo);
    // enlace real con target _blank: abre WhatsApp en otra pestaña sin perder la tienda
    const a = document.createElement('a');
    a.href = urlWhatsApp(mensaje(n, codigo));
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.append(a);
    a.click();
    a.remove();
  });

  $('[data-pedido-vaciar]', dlg)?.addEventListener('click', () => {
    if (confirm('¿Vaciar todo el pedido?')) pedido.vaciar();
  });
}

export function abrePedidoEnNombre() {
  const dlg = $<HTMLDialogElement>('#pedido');
  if (!dlg) return;
  abrir(dlg);
  setTimeout(() => $<HTMLInputElement>('[data-pedido-nombre]', dlg)?.focus(), 350);
}
