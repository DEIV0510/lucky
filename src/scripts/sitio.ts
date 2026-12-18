// Comportamiento general: encabezado, menú, apariciones, indicador de secciones,
// parallax del hero, riel de ángulos, video de la tienda y colores de las tarjetas.
import { urlProducto, fotoPrincipal } from '../lib/sitio';
import { productos } from './datos';
import { $, $$, abrir, preparaDialogo, cambiaFoto, grupoRadio, quieto } from './util';

const html = document.documentElement;

// ─── encabezado: sólido al bajar, se esconde al seguir bajando y vuelve al subir ───
function encabezado() {
  const hd = $('[data-hd]');
  if (!hd) return;
  let y0 = scrollY, pend = false;
  const actualiza = () => {
    pend = false;
    const y = scrollY;
    hd.classList.toggle('solido', y > 8);
    const bajando = y > y0 + 4, subiendo = y < y0 - 4;
    if (bajando && y > 420 && !html.classList.contains('bloqueo')) hd.classList.add('oculto');
    else if (subiendo || y < 420) hd.classList.remove('oculto');
    if (bajando || subiendo) y0 = y;
  };
  addEventListener('scroll', () => {
    if (!pend) {
      pend = true;
      requestAnimationFrame(actualiza);
    }
  }, { passive: true });
  actualiza();
  hd.addEventListener('focusin', () => hd.classList.remove('oculto'));
}

// ─── menú móvil ───
function menu() {
  const dlg = $<HTMLDialogElement>('#menu');
  const btn = $('[data-abrir-menu]');
  if (!dlg || !btn) return;
  preparaDialogo(dlg);
  btn.addEventListener('click', () => {
    const r = btn.getBoundingClientRect();
    dlg.style.setProperty('--ox', `${((r.left + r.width / 2) / innerWidth) * 100}%`);
    dlg.style.setProperty('--oy', `${((r.top + r.height / 2) / innerHeight) * 100}%`);
    abrir(dlg);
  });
}

// ─── apariciones al hacer scroll ───
function apariciones() {
  const els = $$('[data-aparece]');
  if (!els.length) return;
  if (quieto() || !('IntersectionObserver' in window)) {
    els.forEach((e) => e.classList.add('visto'));
    return;
  }
  // escalonado entre hermanos que entran juntos
  const io = new IntersectionObserver(
    (entradas) => {
      let k = 0;
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target as HTMLElement;
        el.style.setProperty('--d', `${Math.min(k++, 4) * 0.08}s`);
        el.classList.add('visto');
        io.unobserve(el);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );
  els.forEach((e) => io.observe(e));
}

// ─── sección actual (indicador lateral + menú superior) ───
function seccionActual() {
  const ids = ['inicio', 'coleccion', 'mujer', 'angulos', 'tienda'];
  const secs = ids.map((id) => document.getElementById(id)).filter((s): s is HTMLElement => !!s);
  if (secs.length < 2 || !('IntersectionObserver' in window)) return;
  const marca = (id: string) => {
    $$('[data-ind]').forEach((a) => a.setAttribute('aria-current', String(a.dataset.ind === id)));
    $$('[data-nav]').forEach((a) => a.setAttribute('aria-current', String(a.dataset.nav === id)));
    html.classList.toggle('sobre-oscuro', id === 'tienda');
  };
  const io = new IntersectionObserver(
    (entradas) => entradas.forEach((en) => en.isIntersecting && marca(en.target.id)),
    { rootMargin: '-48% 0px -48% 0px' },
  );
  secs.forEach((s) => io.observe(s));
}

// ─── hero: profundidad con el puntero y al hacer scroll ───
function hero() {
  const h = $('[data-hero]');
  const esc = $('[data-escena]', h ?? document);
  if (!h || !esc || quieto()) return;
  let visible = true, pend = false, mx = 0, my = 0;
  const pinta = () => {
    pend = false;
    const r = h.getBoundingClientRect();
    esc.style.setProperty('--mx', mx.toFixed(3));
    esc.style.setProperty('--my', my.toFixed(3));
    esc.style.setProperty('--sy', Math.min(1, Math.max(0, -r.top / r.height)).toFixed(3));
  };
  const pide = () => {
    if (!pend && visible) {
      pend = true;
      requestAnimationFrame(pinta);
    }
  };
  new IntersectionObserver(([en]) => (visible = en.isIntersecting)).observe(h);
  addEventListener('scroll', pide, { passive: true });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    h.addEventListener('pointermove', (e) => {
      mx = (e.clientX / innerWidth) * 2 - 1;
      my = (e.clientY / innerHeight) * 2 - 1;
      pide();
    });
    h.addEventListener('pointerleave', () => {
      mx = my = 0;
      pide();
    });
  }
}

// ─── riel de ángulos ───
function riel() {
  const r = $('[data-riel]');
  if (!r) return;
  const ant = $<HTMLButtonElement>('[data-riel-ant]');
  const sig = $<HTMLButtonElement>('[data-riel-sig]');
  const estado = () => {
    if (ant) ant.disabled = r.scrollLeft < 4;
    if (sig) sig.disabled = r.scrollLeft + r.clientWidth >= r.scrollWidth - 4;
  };
  const mueve = (d: number) => r.scrollBy({ left: d * r.clientWidth * 0.75, behavior: quieto() ? 'auto' : 'smooth' });
  ant?.addEventListener('click', () => mueve(-1));
  sig?.addEventListener('click', () => mueve(1));
  r.addEventListener('scroll', estado, { passive: true });
  estado();
}

// ─── video de la tienda: se carga y reproduce solo cuando se ve ───
function video() {
  const v = $<HTMLVideoElement>('[data-video]');
  const b = $<HTMLButtonElement>('[data-video-btn]');
  if (!v || !b) return;
  let pausadoAMano = quieto();
  const estado = () => {
    const sonando = !v.paused;
    b.setAttribute('aria-pressed', String(sonando));
    b.setAttribute('aria-label', sonando ? 'Pausar recorrido' : 'Reproducir recorrido');
  };
  v.addEventListener('play', estado);
  v.addEventListener('pause', estado);
  b.addEventListener('click', () => {
    if (v.paused) {
      pausadoAMano = false;
      v.play().catch(() => {});
    } else {
      pausadoAMano = true;
      v.pause();
    }
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      ([en]) => {
        if (en.isIntersecting && !pausadoAMano) v.play().catch(estado);
        else if (!en.isIntersecting && !v.paused) v.pause();
      },
      { threshold: 0.35 },
    ).observe(v);
  }
  estado();
}

// ─── colores en las tarjetas del catálogo ───
function tarjetas() {
  $$('[data-pc]').forEach((card) => {
    const p = productos().find((x) => x.slug === card.dataset.pc);
    const grupo = $('[role="radiogroup"]', card);
    if (!p || !grupo) return;
    grupoRadio(grupo, (b) => {
      const v = p.variantes.find((x) => x.color === b.dataset.color);
      if (!v) return;
      $('[data-pc-color]', card)!.textContent = v.nombre;
      $$<HTMLAnchorElement>('[data-pc-enlace]', card).forEach((a) => (a.href = urlProducto(p, v)));
      cambiaFoto($('picture', card) as HTMLPictureElement, fotoPrincipal(v), `${p.nombre} referencia ${p.ref}, color ${v.nombre.toLowerCase()}, vista frontal`);
    });
  });
}

export function iniciaSitio() {
  encabezado();
  menu();
  apariciones();
  seccionActual();
  hero();
  riel();
  video();
  tarjetas();
  // volver con «atrás» desde una ficha: la página puede venir de la caché con clases viejas
  addEventListener('pageshow', (e) => {
    if (e.persisted) {
      html.classList.remove('intro', 'intro-sale', 'bloqueo');
      html.classList.add('listo');
    }
  });
}
