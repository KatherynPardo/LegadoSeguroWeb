// Controlador del reporte de fallecimiento: el heredero lo envía desde su portal y el administrador lo revisa.

import { Request, Response } from 'express';
import { aprobarReporte, listarReportes, rechazarReporte, ReglaFallecimiento, reportarFallecimiento } from '../services/fallecimiento.service';
import { obtenerIp } from '../utils/ip';
import { texto } from '../utils/validar';

function responderError(error: unknown, res: Response, accion: string) {
  if (error instanceof ReglaFallecimiento) {
    res.status(error.estado).json({ mensaje: error.message });
    return;
  }
  console.error(`Error al ${accion}:`, error);
  res.status(500).json({ mensaje: `Error al ${accion}` });
}

function leerId(valor: unknown, res: Response): number | null {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) {
    res.status(400).json({ mensaje: 'Identificador no válido' });
    return null;
  }
  return n;
}

// ---- Heredero ----

// POST /api/portal/fallecimiento/:idBeneficiario
export async function reportar(req: Request, res: Response) {
  const idBeneficiario = leerId(req.params.idBeneficiario, res);
  if (idBeneficiario === null) return;

  const fecha = typeof req.body.fechaFallecimiento === 'string' ? req.body.fechaFallecimiento : '';
  const dia = new Date(fecha + 'T00:00:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(dia.getTime()) || dia > new Date() || dia.getFullYear() < 1900) {
    res.status(400).json({ mensaje: 'Escribe una fecha de fallecimiento válida (no puede ser futura)' });
    return;
  }
  const documento = texto(req.body.documento, 30);
  if (!documento || !/^[A-Za-z0-9-]{4,30}$/.test(documento)) {
    res.status(400).json({ mensaje: 'Escribe el número del acta o certificado de defunción (4 a 30 letras o números)' });
    return;
  }
  if (req.body.declaracion !== true) {
    res.status(400).json({ mensaje: 'Debes declarar que la información es verdadera' });
    return;
  }

  try {
    await reportarFallecimiento(res.locals.correoHeredero, idBeneficiario, { fechaFallecimiento: fecha, documento });
    res.status(201).json({ mensaje: 'Reporte enviado. El administrador lo revisará y te avisaremos por correo.' });
  } catch (error) {
    responderError(error, res, 'enviar el reporte');
  }
}

// ---- Administrador ----

export async function obtenerReportes(_req: Request, res: Response) {
  try {
    res.json(await listarReportes());
  } catch (error) {
    responderError(error, res, 'listar los reportes');
  }
}

export async function aprobar(req: Request, res: Response) {
  const id = leerId(req.params.id, res);
  if (id === null) return;
  try {
    const idProceso = await aprobarReporte(id, res.locals.usuarioId, obtenerIp(req));
    res.json({ mensaje: `Reporte aprobado: se abrió el proceso de liberación N.° ${idProceso} y se avisó al titular y a sus herederos`, idProceso });
  } catch (error) {
    responderError(error, res, 'aprobar el reporte');
  }
}

export async function rechazar(req: Request, res: Response) {
  const id = leerId(req.params.id, res);
  if (id === null) return;
  const observacion = texto(req.body.observacion, 300);
  if (!observacion || observacion.length < 10) {
    res.status(400).json({ mensaje: 'Escribe el motivo del rechazo (entre 10 y 300 caracteres)' });
    return;
  }
  try {
    await rechazarReporte(id, observacion, res.locals.usuarioId, obtenerIp(req));
    res.json({ mensaje: 'Reporte rechazado y heredero avisado' });
  } catch (error) {
    responderError(error, res, 'rechazar el reporte');
  }
}
