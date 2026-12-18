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
});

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
