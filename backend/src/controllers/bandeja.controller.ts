// Controlador de las bandejas del administrador: pagos y libro de reclamaciones (solo rol ADMINISTRADOR).

import { Request, Response } from 'express';
import { atenderReclamo, listarPagos, listarReclamos, ReglaBandeja, responderReclamo } from '../services/bandeja.service';
import { generarComprobante } from '../services/comprobante.service';
import { ReglaPago } from '../services/suscripcion.service';
import { obtenerIp } from '../utils/ip';
import { texto } from '../utils/validar';

function responderError(error: unknown, res: Response, accion: string) {
  if (error instanceof ReglaBandeja || error instanceof ReglaPago) {
    res.status(error.estado).json({ mensaje: error.message });
    return;
  }
  console.error(`Error al ${accion}:`, error);
  res.status(500).json({ mensaje: `Error al ${accion}` });
}

function leerNumero(valor: unknown, res: Response, mensaje: string): number | null {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) {
    res.status(400).json({ mensaje });
    return null;
  }
  return n;
}

export async function obtenerPagos(_req: Request, res: Response) {
  try {
    res.json(await listarPagos());
  } catch (error) {
    responderError(error, res, 'listar los pagos');
  }
}

// GET /api/admin/pagos/:numeroPedido/comprobante: el administrador descarga la boleta o factura de cualquier pago aprobado
export async function descargarComprobanteAdmin(req: Request, res: Response) {
  const pedido = leerNumero(req.params.numeroPedido, res, 'Pedido no válido');
  if (pedido === null) return;
  try {
    const { pdf, nombre } = await generarComprobante(pedido, null);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.send(pdf);
  } catch (error) {
    responderError(error, res, 'generar el comprobante');
  }
}

export async function obtenerReclamos(_req: Request, res: Response) {
  try {
    res.json(await listarReclamos());
  } catch (error) {
    responderError(error, res, 'listar los reclamos');
  }
}

export async function marcarEnProceso(req: Request, res: Response) {
  const id = leerNumero(req.params.id, res, 'Reclamo no válido');
  if (id === null) return;
  try {
    await atenderReclamo(id, res.locals.usuarioId, obtenerIp(req));
    res.json({ mensaje: 'Reclamo en proceso' });
  } catch (error) {
    responderError(error, res, 'actualizar el reclamo');
  }
}

export async function enviarRespuesta(req: Request, res: Response) {
  const id = leerNumero(req.params.id, res, 'Reclamo no válido');
  if (id === null) return;
  const respuesta = texto(req.body.respuesta, 2000);
  if (!respuesta || respuesta.length < 10) {
    res.status(400).json({ mensaje: 'Escribe la respuesta (entre 10 y 2000 caracteres)' });
    return;
  }
  try {
    const { correoEnviado } = await responderReclamo(id, respuesta, res.locals.usuarioId, obtenerIp(req));
    res.json({ mensaje: correoEnviado ? 'Respuesta guardada y enviada por correo' : 'Respuesta guardada (el correo no está configurado)' });
  } catch (error) {
    responderError(error, res, 'responder el reclamo');
  }
}
