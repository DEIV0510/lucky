// Ficha de consulta: al elegir un color, el mensaje de WhatsApp lo incluye y las fotos
// se mueven a las de ese color. Sin JavaScript el botón sigue funcionando (primer color).
export function iniciaPrenda() {
  const boton = document.querySelector<HTMLAnchorElement>('[data-consulta]');
  const opciones = document.querySelectorAll<HTMLInputElement>('input[name="color"][data-wa]');
  if (!boton || !opciones.length) return;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  opciones.forEach((op) =>
    op.addEventListener('change', () => {
      if (!op.checked) return;
      boton.href = op.dataset.wa!;
      const foto = document.getElementById(op.dataset.foto!);
      const carril = foto?.parentElement;
      if (!foto || !carril) return;
      // en celular las fotos van en carril horizontal: se desliza solo el carril, no la página
      if (carril.scrollWidth > carril.clientWidth + 1) {
        // el carril es position: relative, así que offsetLeft se mide desde su borde
        carril.scrollTo({ left: foto.offsetLeft - parseFloat(getComputedStyle(carril).paddingLeft), behavior: quieto ? 'auto' : 'smooth' });
      } else {
        const r = foto.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight) foto.scrollIntoView({ block: 'start', behavior: quieto ? 'auto' : 'smooth' });
      }
    }),
  );
}
