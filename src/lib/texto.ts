// Formato sencillo para las páginas editables (privacidad, términos…). Nunca se inserta HTML que
// escriba alguien: todo se escapa y solo se reconocen estas marcas:
//   ## Título           → subtítulo
//   - elemento          → lista
//   línea en blanco     → nuevo párrafo
//   [texto](/ruta/)     → enlace (solo rutas propias, https:, mailto: o tel:)

const escapa = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function enlaceSeguro(href: string) {
  const h = href.trim();
  if (/^\/(?!\/)[\w\-./?=&#%]*$/.test(h) || /^#[\w-]*$/.test(h)) return h;
  if (/^(https:\/\/|mailto:|tel:)[^\s"'<>]+$/i.test(h)) return h;
  return '';
}

function enLinea(s: string) {
  let r = '';
  let i = 0;
  for (const m of s.matchAll(/\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)/g)) {
    r += escapa(s.slice(i, m.index));
    const href = enlaceSeguro(m[2]);
    if (href) {
      const fuera = /^https:/i.test(href);
      r += `<a href="${escapa(href)}"${fuera ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapa(m[1])}</a>`;
    } else r += escapa(m[0]);
    i = m.index! + m[0].length;
  }
  return r + escapa(s.slice(i));
}

export function aHtml(texto: string) {
  const bloques = texto.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  const out: string[] = [];
  for (const b of bloques) {
    const lineas = b.split('\n').filter((l) => l.trim());
    if (!lineas.length) continue;
    let lista: string[] = [];
    let parrafo: string[] = [];
    const cierra = () => {
      if (lista.length) out.push(`<ul>${lista.map((l) => `<li>${enLinea(l)}</li>`).join('')}</ul>`);
      if (parrafo.length) out.push(`<p>${parrafo.map(enLinea).join('<br>')}</p>`);
      lista = [];
      parrafo = [];
    };
    for (const l of lineas) {
      const t = l.trim();
      if (t.startsWith('## ')) {
        cierra();
        out.push(`<h2>${enLinea(t.slice(3))}</h2>`);
      } else if (/^[-•] /.test(t)) {
        if (parrafo.length) cierra();
        lista.push(t.slice(2));
      } else {
        if (lista.length) cierra();
        parrafo.push(t);
      }
    }
    cierra();
  }
  return out.join('');
}

/** Texto plano con saltos de línea → HTML con <br> (escapado). */
export const conSaltos = (s: string) => escapa(s).replace(/\n/g, '<br>');

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** «2026-11-29» → «29 de noviembre de 2026» */
export function fechaLarga(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}
