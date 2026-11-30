// Utilidades compartidas: paneles <dialog>, cambio de foto, grupos de radio y trébol que vuela.
import imagenes from '../data/imagenes.json';
import { srcset, src, type TipoFoto } from '../lib/imagenes';

export const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];

// ─── paneles ───
const html = document.documentElement;
const bloqueo = () => html.classList.toggle('bloqueo', $$('dialog[open]').length > 0);

export function abrir(dlg: HTMLDialogElement) {
  if (dlg.open) return;
  dlg.classList.remove('cierra');
  dlg.showModal();
  bloqueo();
}
export function cerrar(dlg: HTMLDialogElement, inmediato = false) {
  if (!dlg.open) return;
  if (inmediato || quieto()) {
    dlg.close();
    return;
  }
  dlg.classList.add('cierra');
  setTimeout(() => {
    dlg.close();
    dlg.classList.remove('cierra');
  }, 330);
}
export function preparaDialogo(dlg: HTMLDialogElement) {
  dlg.addEventListener('close', bloqueo);
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    cerrar(dlg);
  });
  dlg.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === dlg) cerrar(dlg);
    else if (t.closest('[data-cerrar]')) cerrar(dlg);
    else if (t.closest('[data-cerrar-al-ir]')) cerrar(dlg, true);
  });
}

// ─── cambio de foto con barrido (la nueva sube desde abajo) ───
type IdFoto = keyof typeof imagenes.productos;
export async function cambiaFoto(pic: HTMLPictureElement | null, id: string, tipo: TipoFoto, alt: string, animar = true) {
  if (!pic || !(id in imagenes.productos)) return;
  const img = pic.querySelector('img')!;
  const fuente = pic.querySelector('source');
  const pon = () => {
    if (fuente) fuente.srcset = srcset(id as IdFoto, tipo, 'avif');
    img.srcset = srcset(id as IdFoto, tipo, 'webp');
    img.src = src(id as IdFoto, tipo);
    img.alt = alt;
    pic.dataset.foto = id;
  };
  if (!animar || quieto() || !img.animate) {
    pon();
    return;
  }
  const ease = 'cubic-bezier(0.75, 0, 0.2, 1)';
  await img.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 260, easing: ease, fill: 'forwards' }).finished;
  pon();
  await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  img.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 520, easing: ease, fill: 'forwards' });
}

// ─── grupo de botones role=radio con flechas ───
export function grupoRadio(grupo: HTMLElement, alCambiar: (b: HTMLButtonElement) => void) {
  const btns = $$<HTMLButtonElement>('[role="radio"]', grupo);
  const marca = (b: HTMLButtonElement, foco = false) => {
    btns.forEach((x) => {
      const si = x === b;
      x.setAttribute('aria-checked', String(si));
      x.tabIndex = si ? 0 : -1;
    });
    if (foco) b.focus();
    alCambiar(b);
  };
  btns.forEach((b, i) => {
    b.addEventListener('click', () => b.getAttribute('aria-checked') !== 'true' && marca(b));
    b.addEventListener('keydown', (e) => {
      const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!paso) return;
      e.preventDefault();
      marca(btns[(i + paso + btns.length) % btns.length], true);
    });
  });
  return (color: string) => {
    const b = btns.find((x) => x.dataset.color === color);
    if (b) marca(b);
  };
}

// ─── trébol que vuela hasta el botón de pedido ───
export function vuela(desde: Element) {
  const destino = [$('[data-barra-pedido]:not([hidden])'), $('.hd__pedido')].find((el) => el && el.getBoundingClientRect().width > 0);
  const hd = $('[data-hd]');
  hd?.classList.remove('oculto');
  if (!destino || quieto()) return Promise.resolve();
  const a = desde.getBoundingClientRect();
  const b = destino.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'vuela';
  el.style.left = `${a.left + a.width / 2 - 13}px`;
  el.style.top = `${a.top + a.height / 2 - 13}px`;
  document.body.append(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  return el
    .animate(
      [
        { transform: 'translate(0,0) scale(0.6) rotate(0deg)', opacity: 0 },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 70}px) scale(1.3) rotate(120deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.5) rotate(300deg)`, opacity: 0.9 },
      ],
      { duration: 750, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
    )
    .finished.then(() => el.remove());
}
