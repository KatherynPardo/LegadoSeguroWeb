// Controlador de las notificaciones push (M9): el navegador entrega su suscripción y el sistema la guarda.
// El propietario usa su sesión normal; el heredero, la del portal.

import { Request, Response } from 'express';
import { clavePublica, contarDispositivos, DuenoPush, enviarPush, guardarSuscripcion, leerSuscripcion, quitarSuscripcion } from '../services/push.service';
import { simularInactividad } from '../services/monitoreo.service';
import { pool } from '../config/database';
import { obtenerIp } from '../utils/ip';

const duenoPropietario = (res: Response): DuenoPush => ({ idUsuario: res.locals.usuarioId });
const duenoHeredero = (res: Response): DuenoPush => ({ correoHeredero: res.locals.correoHeredero });

// GET /api/notificaciones/clave (pública): la clave VAPID pública que el navegador necesita para suscribirse
export function verClave(_req: Request, res: Response) {
  const clave = clavePublica();
  if (!clave) {
    res.status(503).json({ mensaje: 'Las notificaciones no están configuradas en el servidor' });
    return;
  }
  res.json({ clave });
}

async function suscribir(req: Request, res: Response, dueno: DuenoPush) {
  const s = leerSuscripcion(req.body?.suscripcion);
  if (!s) {
    res.status(400).json({ mensaje: 'La suscripción del navegador no es válida' });
    return;
  }
  try {
    await guardarSuscripcion(dueno, s);
    res.status(201).json({ mensaje: 'Notificaciones activadas en este dispositivo', dispositivos: await contarDispositivos(dueno) });
  } catch (error) {
    console.error('Error al guardar la suscripción push:', error);
    res.status(500).json({ mensaje: 'Error al activar las notificaciones' });
  }
}

async function desuscribir(req: Request, res: Response) {
  const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
  if (!endpoint) {
    res.status(400).json({ mensaje: 'Falta el dispositivo' });
    return;
  }
  try {
    await quitarSuscripcion(endpoint);
    res.json({ mensaje: 'Notificaciones desactivadas en este dispositivo' });
  } catch (error) {
    console.error('Error al quitar la suscripción push:', error);
    res.status(500).json({ mensaje: 'Error al desactivar las notificaciones' });
  }
}

async function probar(res: Response, dueno: DuenoPush, url: string) {
  const enviados = await enviarPush(dueno, 'Notificaciones activadas', 'Así te avisaremos de las alertas y de tu legado, aunque la app esté cerrada.', url);
  if (enviados === 0) {
    res.status(409).json({ mensaje: 'No hay dispositivos con las notificaciones activadas' });
    return;
  }
  res.json({ mensaje: `Notificación de prueba enviada a ${enviados} dispositivo(s)` });
}

// ---- Propietario ----
export const suscribirPropietario = (req: Request, res: Response) => suscribir(req, res, duenoPropietario(res));
export const desuscribirPropietario = (req: Request, res: Response) => desuscribir(req, res);
export const probarPropietario = (_req: Request, res: Response) => probar(res, duenoPropietario(res), '/dashboard');

// ---- Heredero (portal) ----
export const suscribirHeredero = (req: Request, res: Response) => suscribir(req, res, duenoHeredero(res));
export const desuscribirHeredero = (req: Request, res: Response) => desuscribir(req, res);
export const probarHeredero = (_req: Request, res: Response) => probar(res, duenoHeredero(res), '/portal');

// ---- Administrador: demostración ----
// POST /api/admin/usuarios/:id/simular-inactividad
export async function simular(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Usuario no válido' });
    return;
  }
  try {
    const problema = await simularInactividad(id);
    if (problema) {
      res.status(409).json({ mensaje: problema });
      return;
    }
    await pool.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
       VALUES ($1, 'SIMULAR_INACTIVIDAD', 'usuario', $2, 'Demostración: el administrador envió la alerta de inactividad', $3)`,
      [res.locals.usuarioId, id, obtenerIp(req)]
    );
    res.json({ mensaje: 'Alerta enviada por correo y como notificación a los dispositivos del usuario' });
  } catch (error) {
    console.error('Error al simular la inactividad:', error);
    res.status(500).json({ mensaje: 'Error al simular la inactividad' });
  }
}
