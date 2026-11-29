// Controlador de la administración de planes (solo rol ADMINISTRADOR).

import { Request, Response } from 'express';
import { cambiarEstadoPlan, crearPlan, DatosPlan, editarPlan, listarTodos, ReglaPlan } from '../services/plan.service';
import { obtenerIp } from '../utils/ip';
import { texto } from '../utils/validar';

function responderError(error: unknown, res: Response, accion: string) {
  if (error instanceof ReglaPlan) {
    res.status(error.estado).json({ mensaje: error.message });
    return;
  }
  console.error(`Error al ${accion}:`, error);
  res.status(500).json({ mensaje: `Error al ${accion}` });
}

function leerId(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Plan no válido' });
    return null;
  }
  return id;
}

// Valida los datos del plan. Devuelve los datos limpios o el mensaje de error.
function leerPlan(body: any): DatosPlan | string {
  const nombre = texto(body.nombre, 50);
  if (!nombre) return 'El nombre es obligatorio (máximo 50 caracteres)';

  const descripcion = body.descripcion ? texto(body.descripcion, 300) : null;
  if (body.descripcion && !descripcion) return 'La descripción no es válida (máximo 300 caracteres)';

  const precio = body.precio;
  if (typeof precio !== 'number' || !Number.isFinite(precio) || precio < 0 || precio > 9999.99
      || Math.abs(precio * 100 - Math.round(precio * 100)) > 1e-6) {
    return 'El precio debe estar entre 0 y 9999.99, con dos decimales como máximo';
  }

  // null = herederos ilimitados
  const limite = body.limiteHerederos;
  if (limite !== null && (!Number.isInteger(limite) || limite < 1 || limite > 100)) {
    return 'El límite de herederos debe ser un número entre 1 y 100, o ilimitado';
  }
  return { nombre, descripcion, precio: Math.round(precio * 100) / 100, limiteHerederos: limite };
}

export async function obtenerPlanes(_req: Request, res: Response) {
  try {
    res.json(await listarTodos());
  } catch (error) {
    responderError(error, res, 'listar los planes');
  }
}

export async function registrarPlan(req: Request, res: Response) {
  const datos = leerPlan(req.body);
  if (typeof datos === 'string') {
    res.status(400).json({ mensaje: datos });
    return;
  }
  try {
    const id = await crearPlan(datos, res.locals.usuarioId, obtenerIp(req));
    res.status(201).json({ id });
  } catch (error) {
    responderError(error, res, 'crear el plan');
  }
}

export async function modificarPlan(req: Request, res: Response) {
  const id = leerId(req, res);
  if (id === null) return;
  const datos = leerPlan(req.body);
  if (typeof datos === 'string') {
    res.status(400).json({ mensaje: datos });
    return;
  }
  try {
    await editarPlan(id, datos, res.locals.usuarioId, obtenerIp(req));
    res.json({ mensaje: 'Plan actualizado' });
  } catch (error) {
    responderError(error, res, 'actualizar el plan');
  }
}

export async function actualizarEstadoPlan(req: Request, res: Response) {
  const id = leerId(req, res);
  if (id === null) return;
  const { estado } = req.body;
  if (estado !== 'ACTIVO' && estado !== 'INACTIVO') {
    res.status(400).json({ mensaje: 'Estado no válido' });
    return;
  }
  try {
    await cambiarEstadoPlan(id, estado, res.locals.usuarioId, obtenerIp(req));
    res.json({ mensaje: estado === 'ACTIVO' ? 'Plan activado' : 'Plan desactivado' });
  } catch (error) {
    responderError(error, res, 'cambiar el estado del plan');
  }
}
