// Datos de la petición en curso (IP) disponibles en todo el servidor sin pasarlos a mano.
import { AsyncLocalStorage } from 'node:async_hooks';

export const contexto = new AsyncLocalStorage<{ ip: string }>();
export const ipActual = () => contexto.getStore()?.ip ?? '';
