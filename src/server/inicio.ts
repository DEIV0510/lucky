// Arranque del servidor: abre la base, la llena la primera vez con los datos actuales de la tienda,
// crea el administrador desde el entorno (si corresponde) y programa la copia automática diaria.
import fs from 'node:fs';
import { registrarInicio, base, correr } from './db';
import { RUTAS } from './entorno';
import { sembrar } from './sembrar';
import { publicar, ultimaPublicacion } from './sitio';
import { adminDesdeEntorno } from './sesion';
import { respaldoAutomatico } from './respaldos';

registrarInicio((db) => {
  if (sembrar(db)) console.log('[lucky] Base de datos creada con los productos, fotos y textos actuales de la tienda.');
  if (!ultimaPublicacion()) publicar(null, 'Datos importados del sitio');
  adminDesdeEntorno();
  // restos de tareas interrumpidas
  for (const n of fs.readdirSync(RUTAS.temporal)) fs.rmSync(`${RUTAS.temporal}/${n}`, { recursive: true, force: true });
  correr('DELETE FROM limites WHERE desde < ?', new Date(Date.now() - 86400e3).toISOString());
});

const G = globalThis as unknown as { __luckyTareas?: boolean };
export function iniciar() {
  base();
  if (!G.__luckyTareas) {
    G.__luckyTareas = true;
    const copia = () => respaldoAutomatico().catch((e) => console.error('[lucky] copia automática:', e instanceof Error ? e.message : e));
    setTimeout(copia, 5 * 60e3).unref();
    setInterval(copia, 3600e3).unref();
    setInterval(() => {
      try {
        correr('DELETE FROM limites WHERE desde < ?', new Date(Date.now() - 86400e3).toISOString());
        correr('DELETE FROM sesiones WHERE expira < ?', new Date().toISOString());
      } catch {}
    }, 3600e3).unref();
  }
}
