// Controlador de administración (solo rol ADMINISTRADOR).

import { Request, Response } from 'express';
import {
  adelantarAlerta, adelantarEspera, adelantarMembresia, cambiarEstado, listarAlertas, listarAuditoria, listarObjeciones, listarProcesosEnEspera, listarUsuarios,
  resolverObjecionAdmin
} from '../services/admin.service';
import { ejecutarMonitoreo } from '../services/monitoreo.service';
import { pool } from '../config/database';
import { obtenerIp } from '../utils/ip';
import { CRON_SECRET } from '../config/env';

export async function obtenerAuditoria(_req: Request, res: Response) {
  try {
    res.json(await listarAuditoria());
  } catch (error) {
    console.error('Error al listar la auditoría:', error);
    res.status(500).json({ mensaje: 'Error al listar la auditoría' });
  }
}

export async function obtenerUsuarios(_req: Request, res: Response) {
  try {
    res.json(await listarUsuarios());
  } catch (error) {
    console.error('Error al listar usuarios:', error);
    res.status(500).json({ mensaje: 'Error al listar usuarios' });
  }
}

export async function actualizarEstado(req: Request, res: Response) {
  const id = Number(req.params.id);
  const { estado } = req.body;

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Usuario no válido' });
    return;
  }
  if (estado !== 'ACTIVO' && estado !== 'INACTIVO') {
    res.status(400).json({ mensaje: 'Estado no válido' });
    return;
  }
  if (id === res.locals.usuarioId) {
    res.status(400).json({ mensaje: 'No puedes desactivar tu propia cuenta' });
    return;
  }

  try {
    const existe = await cambiarEstado(id, estado, res.locals.usuarioId, obtenerIp(req));
    if (!existe) {
      res.status(404).json({ mensaje: 'Usuario no encontrado' });
      return;
    }
    res.json({ mensaje: estado === 'ACTIVO' ? 'Cuenta activada' : 'Cuenta desactivada' });
  } catch (error) {
    console.error('Error al cambiar el estado:', error);
    res.status(500).json({ mensaje: 'Error al actualizar el usuario' });
  }
}

export async function obtenerAlertas(_req: Request, res: Response) {
  try {
    res.json(await listarAlertas());
  } catch (error) {
    console.error('Error al listar las alertas:', error);
    res.status(500).json({ mensaje: 'Error al listar las alertas' });
  }
}

// Ejecuta el monitoreo ahora mismo, sin esperar la revisión de cada hora
export async function ejecutarMonitoreoAhora(req: Request, res: Response) {
  try {
    const resumen = await ejecutarMonitoreo();
    await pool.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, descripcion, ip_origen)
       VALUES ($1, 'EJECUTAR_MONITOREO', 'proceso_liberacion', $2, $3)`,
      [res.locals.usuarioId, `Revisados ${resumen.revisados}: ${resumen.alertas} alerta(s), ${resumen.iniciados} proceso(s), ${resumen.liberados} liberado(s), ${resumen.membresias} membresía(s)`, obtenerIp(req)]
    );
    res.json(resumen);
  } catch (error) {
    console.error('Error al ejecutar el monitoreo:', error);
    res.status(500).json({ mensaje: 'Error al ejecutar el monitoreo' });
  }
}

export async function adelantarVencimiento(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Alerta no válida' });
    return;
  }

  try {
    const hecho = await adelantarAlerta(id, res.locals.usuarioId, obtenerIp(req));
    if (!hecho) {
      res.status(404).json({ mensaje: 'La alerta no existe o ya no está pendiente' });
      return;
    }
    res.json({ mensaje: 'Plazo adelantado: ejecuta el monitoreo para abrir el proceso' });
  } catch (error) {
    console.error('Error al adelantar la alerta:', error);
    res.status(500).json({ mensaje: 'Error al adelantar la alerta' });
  }
}

export async function obtenerProcesosEnEspera(_req: Request, res: Response) {
  try {
    res.json(await listarProcesosEnEspera());
  } catch (error) {
    console.error('Error al listar los procesos en espera:', error);
    res.status(500).json({ mensaje: 'Error al listar los procesos en espera' });
  }
}

// Solo para pruebas y la demostración: termina ya la espera final de un proceso
export async function adelantarFinEspera(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Proceso no válido' });
    return;
  }

  try {
    const hecho = await adelantarEspera(id, res.locals.usuarioId, obtenerIp(req));
    if (!hecho) {
      res.status(404).json({ mensaje: 'El proceso no existe o ya no está en la espera final' });
      return;
    }
    res.json({ mensaje: 'Espera adelantada: ejecuta el monitoreo para liberar el legado' });
  } catch (error) {
    console.error('Error al adelantar la espera:', error);
    res.status(500).json({ mensaje: 'Error al adelantar la espera' });
  }
}

// POST /api/admin/usuarios/:id/adelantar-membresia (solo pruebas): una etapa del vencimiento por pulsación
export async function adelantarVencimientoMembresia(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Usuario no válido' });
    return;
  }
  try {
    const mensaje = await adelantarMembresia(id, res.locals.usuarioId, obtenerIp(req));
    if (!mensaje) {
      res.status(409).json({ mensaje: 'Ese usuario no tiene un plan de pago activo' });
      return;
    }
    res.json({ mensaje });
  } catch (error) {
    console.error('Error al adelantar la membresía:', error);
    res.status(500).json({ mensaje: 'Error al adelantar la membresía' });
  }
}

// GET /api/admin/objeciones: todas las objeciones, primero las abiertas
export async function obtenerObjeciones(_req: Request, res: Response) {
  try {
    res.json(await listarObjeciones());
  } catch (error) {
    console.error('Error al listar las objeciones:', error);
    res.status(500).json({ mensaje: 'Error al listar las objeciones' });
  }
}

// POST /api/admin/objeciones/:id/resolver  { decision: 'DESESTIMAR' | 'CANCELAR_PROCESO', nota }
export async function resolverObjecion(req: Request, res: Response) {
  const id = Number(req.params.id);
  const decision = req.body?.decision;
  const nota = typeof req.body?.nota === 'string' ? req.body.nota.trim() : '';
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Objeción no válida' });
    return;
  }
  if (decision !== 'DESESTIMAR' && decision !== 'CANCELAR_PROCESO') {
    res.status(400).json({ mensaje: 'Elige desestimar la objeción o cancelar el proceso' });
    return;
  }
  if (nota.length < 10 || nota.length > 250) {
    res.status(400).json({ mensaje: 'Escribe el motivo de la decisión (entre 10 y 250 caracteres): se le envía al heredero' });
    return;
  }

  try {
    const mensaje = await resolverObjecionAdmin(id, decision, nota, res.locals.usuarioId, obtenerIp(req));
    if (!mensaje) {
      res.status(409).json({ mensaje: 'La objeción ya fue resuelta o su proceso ya terminó' });
      return;
    }
    res.json({ mensaje });
  } catch (error) {
    console.error('Error al resolver la objeción:', error);
    res.status(500).json({ mensaje: 'Error al resolver la objeción' });
  }
}

// GET /api/cron/monitoreo: lo llama el cron diario de Vercel con "Authorization: Bearer <CRON_SECRET>".
// Sin la clave configurada o con otra clave, no hace nada: nadie más puede disparar el monitoreo.
export async function monitoreoPorCron(req: Request, res: Response) {
  if (!CRON_SECRET || req.headers.authorization !== `Bearer ${CRON_SECRET}`) {
    res.status(401).json({ mensaje: 'No autorizado' });
    return;
  }
  try {
    const resumen = await ejecutarMonitoreo();
    await pool.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, descripcion)
       VALUES (NULL, 'EJECUTAR_MONITOREO', 'proceso_liberacion', $1)`,
      [`Cron diario: revisados ${resumen.revisados}, ${resumen.alertas} alerta(s), ${resumen.iniciados} proceso(s), ${resumen.liberados} liberado(s), ${resumen.membresias} membresía(s)`]
    );
    res.json(resumen);
  } catch (error) {
    console.error('Error en el monitoreo por cron:', error);
    res.status(500).json({ mensaje: 'Error al ejecutar el monitoreo' });
  }
}
