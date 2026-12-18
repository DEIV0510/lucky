// Ayudas para las páginas del panel: leer formularios con validación y avisos después de guardar.
// Todo lo que llega del navegador se trata como no confiable: se limpia, se recorta y se valida.
import type { AstroGlobal } from 'astro';
import { HTTPS } from './entorno';

export const COOKIE_AVISO = 'lucky_aviso';

type Astro = Pick<AstroGlobal, 'cookies' | 'redirect'>;

/** Guarda un aviso para mostrarlo en la siguiente página (después de redirigir). */
export function avisar(A: Astro, tipo: 'ok' | 'error', texto: string) {
  A.cookies.set(COOKIE_AVISO, Buffer.from(JSON.stringify({ tipo, texto: texto.slice(0, 300) })).toString('base64url'), {
    path: '/admin/',
    httpOnly: true,
    sameSite: 'strict',
    secure: HTTPS,
    maxAge: 60,
  });
}

/** Redirige (303) con un aviso. Patrón POST → redirección → GET: recargar no repite el envío. */
export function volver(A: Astro, url: string, tipo: 'ok' | 'error', texto: string) {
  avisar(A, tipo, texto);
  return A.redirect(url, 303);
}

// caracteres de control e invisibles que no deben quedar guardados (se conservan saltos de línea)
const RAROS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁯﻿]/g;

export class Datos {
  constructor(private fd: FormData) {}
  static async de(req: Request) {
    return new Datos(await req.formData());
  }
  private crudo(k: string) {
    const v = this.fd.get(k);
    return typeof v === 'string' ? v : '';
  }
  /** Contraseña tal cual (sin recortar espacios ni cambiar nada). */
  clave(k: string) {
    return this.crudo(k).slice(0, 201);
  }
  /** Texto de una línea. */
  linea(k: string, max = 200) {
    return this.crudo(k).normalize('NFC').replace(RAROS, '').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  /** Texto de varias líneas. */
  texto(k: string, max = 5000) {
    return this.crudo(k).normalize('NFC').replace(/\r\n?/g, '\n').replace(RAROS, '').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
  }
  entero(k: string, min: number, max: number, defecto: number | null = null) {
    const t = this.crudo(k).replace(/[^\d-]/g, '');
    if (!t || !/^-?\d{1,12}$/.test(t)) return defecto;
    const n = Number(t);
    return n < min || n > max ? defecto : n;
  }
  /** Precio en pesos: acepta «150.000», «$150000» o «150 000». Vacío = sin precio. */
  precio(k: string): number | null | 'mal' {
    const t = this.crudo(k).trim();
    if (!t) return null;
    const d = t.replace(/[$\s.,]/g, '');
    if (!/^\d{1,9}$/.test(d)) return 'mal';
    return Number(d);
  }
  si(k: string) {
    const v = this.crudo(k);
    return v === '1' || v === 'on' || v === 'si';
  }
  uno<T extends string>(k: string, opciones: readonly T[], defecto: T): T {
    const v = this.crudo(k) as T;
    return opciones.includes(v) ? v : defecto;
  }
  todos(k: string, max = 500) {
    return this.fd
      .getAll(k)
      .filter((v): v is string => typeof v === 'string')
      .slice(0, max);
  }
  archivo(k: string) {
    const v = this.fd.get(k);
    return v instanceof File && v.size > 0 ? v : null;
  }
  archivos(k: string, max = 30) {
    return this.fd
      .getAll(k)
      .filter((v): v is File => v instanceof File && v.size > 0)
      .slice(0, max);
  }
  get accion() {
    return this.linea('accion', 40);
  }
}

/** Color #rrggbb válido (o '' si no lo es). */
export const colorHex = (s: string) => (/^#[0-9a-f]{6}$/i.test(s.trim()) ? s.trim().toLowerCase() : '');

/** Texto a identificador para URL: «Baggy Extra Cargo 069» → «baggy-extra-cargo-069». */
export const aSlug = (s: string, max = 80) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Fecha y hora legible en Colombia. */
export function fechaHora(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function tamano(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

/** Paginación simple. */
export function paginar(total: number, pagina: number, porPagina: number) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const actual = Math.min(Math.max(1, pagina || 1), paginas);
  return { paginas, actual, desde: (actual - 1) * porPagina, porPagina, total };
}

/** Mensaje de error para mostrar (nunca la pila ni rutas internas). */
export const mensajeError = (e: unknown) => {
  if (e instanceof Error) {
    const m = e.message;
    // errores propios (en español) se muestran; los técnicos no
    if (/^[A-ZÁÉÍÓÚÑ«¡¿]/.test(m) && !/(?:^|[\s'"(«])[A-Za-z]:[\\/]|file:\/|\/(?:home|usr|var|tmp|srv|opt|root|mnt)\/|node_modules|SQLITE|ENOENT|EACCES|EPERM/.test(m)) return m;
    if (/UNIQUE constraint failed: productos\.ref/.test(m)) return 'Ya existe un producto con esa referencia.';
    if (/UNIQUE constraint failed: productos\.slug/.test(m)) return 'Ya existe un producto con esa dirección (slug).';
    if (/UNIQUE constraint failed/.test(m)) return 'Ya existe un registro con ese valor.';
    if (/FOREIGN KEY/.test(m)) return 'No se puede: hay otros datos que dependen de esto.';
  }
  console.error('[lucky] error en el panel:', e);
  return 'No se pudo completar. Intenta de nuevo.';
};
