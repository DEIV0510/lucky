// Ayudas del panel. Todo funciona sin JavaScript; esto solo agrega confirmaciones y comodidades.

// Confirmación antes de acciones delicadas: <form data-confirmar="¿Seguro…?"> o <button data-confirmar>
document.addEventListener('submit', (e) => {
  const form = e.target as HTMLFormElement;
  const boton = (e as SubmitEvent).submitter as HTMLElement | null;
  const texto = boton?.dataset.confirmar ?? form.dataset.confirmar;
  if (texto && !confirm(texto)) {
    e.preventDefault();
    return;
  }
  sucio.delete(form);
  // evita el doble envío (dos clics seguidos)
  if (form.dataset.enviando) {
    e.preventDefault();
    return;
  }
  form.dataset.enviando = '1';
  setTimeout(() => delete form.dataset.enviando, 4000);
  // formularios con fotos: se achican en el navegador y se suben de a una (ver más abajo)
  const conFotos = [...form.querySelectorAll<HTMLInputElement>('input[type=file]')].filter((i) => !i.disabled && i.files?.length);
  if (conFotos.length && form.enctype === 'multipart/form-data' && !form.dataset.listo) {
    e.preventDefault();
    subirFormulario(form, conFotos, boton as HTMLButtonElement | null);
  }
});

// ─── Fotos ───
// En Vercel cada envío puede pesar como mucho 4,5 MB. Antes de mandarlas, las fotos grandes se achican
// aquí (la tienda las usa hasta 1600 px de ancho) y se suben de a una a /admin/subir/; después el
// formulario se envía con los ids. El servidor igual revisa cada archivo y lo vuelve a generar.
const LIMITE = 3.5 * 1024 * 1024;
const extension = (t: string) => (t === 'image/jpeg' ? '.jpg' : t === 'image/png' ? '.png' : '.webp');
const comoBlob = (c: HTMLCanvasElement, tipo: string, q?: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, tipo, q));

async function achicar(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(f.type)) return f;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    return f; // el servidor dirá si no es una imagen válida
  }
  try {
    const escala = Math.min(1, 2000 / bmp.width, 3000 / bmp.height);
    if (escala === 1 && f.size <= LIMITE) return f;
    let w = Math.round(bmp.width * escala);
    let h = Math.round(bmp.height * escala);
    const tipo = f.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    for (let i = 0; i < 6; i++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
      let b = await comoBlob(c, tipo, 0.9);
      // Safari no genera WebP: PNG (conserva la transparencia)
      if (b && tipo === 'image/webp' && b.type !== 'image/webp') b = await comoBlob(c, 'image/png');
      if (b && b.size <= LIMITE) return new File([b], f.name.replace(/\.[^.]*$/, '') + extension(b.type), { type: b.type });
      w = Math.round(w * 0.8);
      h = Math.round(h * 0.8);
    }
  } finally {
    bmp.close();
  }
  throw new Error(`«${f.name}» pesa demasiado, incluso achicada.`);
}

async function respuesta(r: Response) {
  const t = await r.text();
  try {
    return JSON.parse(t) as { ok: boolean; id?: string; error?: string };
  } catch {
    return { ok: false, error: r.status === 413 ? 'La foto pesa demasiado.' : t.slice(0, 200) || 'No se pudo subir la foto.' };
  }
}

async function subirFormulario(form: HTMLFormElement, entradas: HTMLInputElement[], boton: HTMLButtonElement | null) {
  const estado = form.querySelector<HTMLElement>('.subiendo') ?? document.createElement('p');
  estado.className = 'subiendo chico';
  estado.setAttribute('role', 'status');
  form.append(estado);
  if (boton) boton.disabled = true;
  const csrf = form.querySelector<HTMLInputElement>('input[name=_csrf]')?.value ?? '';
  try {
    if (form.dataset.subida === 'directa') {
      // reemplazar una foto, logo, banner: un solo envío con el archivo ya achicado
      const fd = new FormData(form);
      if (boton?.name) fd.set(boton.name, boton.value);
      for (const i of entradas) {
        fd.delete(i.name);
        for (const f of [...i.files!]) fd.append(i.name, await achicar(f));
      }
      estado.textContent = 'Subiendo…';
      const r = await fetch(form.action, { method: 'POST', body: fd, credentials: 'same-origin' });
      if (r.redirected || r.ok) {
        location.href = r.url;
        return;
      }
      throw new Error((await respuesta(r)).error);
    }
    const total = entradas.reduce((n, i) => n + i.files!.length, 0);
    let n = 0;
    for (const i of entradas) {
      for (const f of [...i.files!]) {
        n++;
        estado.textContent = `Subiendo foto ${n} de ${total}…`;
        const fd = new FormData();
        fd.append('_csrf', csrf);
        fd.append('archivo', await achicar(f));
        const j = await respuesta(await fetch('/admin/subir/', { method: 'POST', body: fd, credentials: 'same-origin' }));
        if (!j.ok || !j.id) throw new Error(j.error || 'No se pudo subir la foto.');
        const oculto = document.createElement('input');
        oculto.type = 'hidden';
        oculto.name = `${i.name}_ids`;
        oculto.value = j.id;
        form.append(oculto);
        // la que ya subió sale de la lista (si algo falla y se reintenta, no se repite)
        const resto = new DataTransfer();
        [...i.files!].filter((x) => x !== f).forEach((x) => resto.items.add(x));
        i.files = resto.files;
      }
      i.disabled = true;
    }
    estado.textContent = 'Guardando…';
    if (boton?.name) {
      const b = document.createElement('input');
      b.type = 'hidden';
      b.name = boton.name;
      b.value = boton.value;
      form.append(b);
    }
    form.dataset.listo = '1';
    HTMLFormElement.prototype.submit.call(form);
  } catch (err) {
    estado.textContent = err instanceof Error ? err.message : 'No se pudo subir.';
    estado.classList.add('subiendo--error');
    if (boton) boton.disabled = false;
    delete form.dataset.enviando;
  }
}

// Listas que se envían solas al cambiar (filtros)
document.querySelectorAll<HTMLSelectElement>('select[data-auto]').forEach((s) => s.addEventListener('change', () => s.form?.requestSubmit()));

// Aviso al salir con cambios sin guardar
const sucio = new Set<HTMLFormElement>();
document.querySelectorAll<HTMLFormElement>('form[data-cuidar]').forEach((f) => {
  f.addEventListener('input', () => sucio.add(f));
});
addEventListener('beforeunload', (e) => {
  if (sucio.size) {
    e.preventDefault();
  }
});

// Vista previa de fotos antes de subir
document.querySelectorAll<HTMLInputElement>('input[type=file][data-previa]').forEach((inp) => {
  const destino = document.getElementById(inp.dataset.previa!);
  if (!destino) return;
  inp.addEventListener('change', () => {
    destino.replaceChildren();
    [...(inp.files ?? [])].slice(0, 12).forEach((f) => {
      if (!/^image\/(jpeg|png|webp|avif)$/.test(f.type)) return;
      const img = document.createElement('img');
      img.src = URL.createObjectURL(f);
      img.alt = '';
      img.className = 'mini';
      img.onload = () => URL.revokeObjectURL(img.src);
      destino.append(img);
    });
  });
});

// Marcar o desmarcar todas las casillas de una tabla
document.querySelectorAll<HTMLInputElement>('input[data-todas]').forEach((t) => {
  t.addEventListener('change', () => {
    document.querySelectorAll<HTMLInputElement>(`input[name="${t.dataset.todas}"]`).forEach((c) => (c.checked = t.checked));
  });
});

// Contador de caracteres (SEO)
document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-contar]').forEach((c) => {
  const out = document.createElement('small');
  const max = Number(c.dataset.contar);
  const pinta = () => {
    const n = c.value.length;
    out.textContent = `${n} caracteres${n > max ? ` · se recomienda hasta ${max}` : ''}`;
  };
  c.after(out);
  c.addEventListener('input', pinta);
  pinta();
});

// Sincroniza el selector de color con su campo de texto (#rrggbb)
document.querySelectorAll<HTMLInputElement>('input[type=color][data-par]').forEach((c) => {
  const t = document.getElementById(c.dataset.par!) as HTMLInputElement | null;
  if (!t) return;
  c.addEventListener('input', () => (t.value = c.value));
  t.addEventListener('input', () => {
    if (/^#[0-9a-f]{6}$/i.test(t.value)) c.value = t.value;
  });
});
