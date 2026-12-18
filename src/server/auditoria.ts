// Registro de auditoría: quién hizo qué y cuándo. Solo se agrega; el panel no permite borrarlo.
import { correr, uno, ahora } from './db';
import { ipActual } from './contexto';

export function registrar(adminId: number | null, accion: string, entidad: string, entidadId: string, resumen: string, detalle?: unknown, ip = '') {
  const usuario = adminId ? ((uno('SELECT usuario FROM admins WHERE id = ?', adminId)?.usuario as string) ?? '') : '';
  correr(
    'INSERT INTO auditoria (fecha, admin_id, usuario, ip, accion, entidad, entidad_id, resumen, detalle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ahora(),
    adminId,
    usuario,
    ip || ipActual(),
    accion,
    entidad,
    entidadId,
    resumen.slice(0, 300),
    detalle === undefined ? null : JSON.stringify(detalle).slice(0, 20000),
  );
}
