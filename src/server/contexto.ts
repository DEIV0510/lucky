// Datos de la petición en curso disponibles en todo el servidor sin pasarlos a mano:
// IP, fotos generadas o borradas (para guardarlas en el borrador) y lo que se hizo (mensaje del commit).
import { AsyncLocalStorage } from 'node:async_hooks';

export interface Contexto {
  ip: string;
  archivos: string[];
  borradas: string[];
  hechos: string[];
}
export const contexto = new AsyncLocalStorage<Contexto>();
export const ipActual = () => contexto.getStore()?.ip ?? '';
export const nuevoContexto = (ip: string): Contexto => ({ ip, archivos: [], borradas: [], hechos: [] });
