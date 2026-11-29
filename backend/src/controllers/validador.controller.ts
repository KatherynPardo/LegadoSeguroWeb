// Controlador del validador externo: el propietario lo registra y el validador decide desde su portal.

import { Request, Response } from 'express';
import {
  decidirValidacion, entrarValidador, enviarCodigoValidador, guardarValidador, obtenerValidador, ReglaValidador, solicitudesDelValidador
} from '../services/validador.service';
import { esCorreo, esTelefono, texto } from '../utils/validar';

function responderError(error: unknown, res: Response, accion: string) {
  if (error instanceof ReglaValidador) {
    res.status(error.estado).json({ mensaje: error.message });
    return;
  }
  console.error(`Error al ${accion}:`, error);
  res.status(500).json({ mensaje: `Error al ${accion}` });
}

// ---- Propietario ----

export async function verValidador(_req: Request, res: Response) {
  try {
    res.json(await obtenerValidador(res.locals.usuarioId));
  } catch (error) {
    responderError(error, res, 'obtener el validador');
  }
}

export async function registrarValidador(req: Request, res: Response) {
  const nombres = texto(req.body.nombres, 100);
  const correo = typeof req.body.correo === 'string' ? req.body.correo.trim().toLowerCase() : '';
  const telefono = req.body.telefono ? String(req.body.telefono).trim() : null;
  if (!nombres || nombres.length < 3) {
    res.status(400).json({ mensaje: 'Escribe el nombre del validador' });
    return;
  }
  if (!esCorreo(correo) || correo.length > 150) {
    res.status(400).json({ mensaje: 'El correo del validador no es válido' });
    return;
  }
  if (telefono !== null && !esTelefono(telefono)) {
    res.status(400).json({ mensaje: 'El teléfono debe tener 9 dígitos' });
    return;
  }
  try {
    await guardarValidador(res.locals.usuarioId, { nombres, correo, telefono });
    res.json({ mensaje: 'Validador guardado' });
  } catch (error) {
    responderError(error, res, 'guardar el validador');
  }
}

// ---- Portal del validador ----

export async function pedirCodigo(req: Request, res: Response) {
  const correo = typeof req.body.correo === 'string' ? req.body.correo.trim().toLowerCase() : '';
  if (!esCorreo(correo)) {
    res.status(400).json({ mensaje: 'Ingresa un correo válido' });
    return;
  }
  try {
    await enviarCodigoValidador(correo);
    res.json({ mensaje: 'Si tu correo está registrado como validador, te enviamos un código' });
  } catch (error) {
    responderError(error, res, 'enviar el código');
  }
}

export async function entrar(req: Request, res: Response) {
  const { correo, codigo } = req.body;
  if (typeof correo !== 'string' || typeof codigo !== 'string' || !/^\d{6}$/.test(codigo)) {
    res.status(400).json({ mensaje: 'Ingresa el código de 6 dígitos' });
    return;
  }
  try {
    const sesion = await entrarValidador(correo.trim().toLowerCase(), codigo);
    if (!sesion) {
      res.status(400).json({ mensaje: 'El código es incorrecto o ya venció' });
      return;
    }
    res.json(sesion);
  } catch (error) {
    responderError(error, res, 'ingresar');
  }
}

export async function verSolicitudes(_req: Request, res: Response) {
  try {
    res.json(await solicitudesDelValidador(res.locals.correoValidador));
  } catch (error) {
    responderError(error, res, 'obtener las solicitudes');
  }
}

export async function decidir(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Solicitud no válida' });
    return;
  }
  if (typeof req.body.aprobar !== 'boolean') {
    res.status(400).json({ mensaje: 'Indica si apruebas o rechazas' });
    return;
  }
  const observacion = req.body.observacion ? texto(req.body.observacion, 300) : null;
  if (!req.body.aprobar && (!observacion || observacion.length < 10)) {
    res.status(400).json({ mensaje: 'Para rechazar, escribe el motivo (entre 10 y 300 caracteres)' });
    return;
  }
  try {
    await decidirValidacion(res.locals.correoValidador, id, req.body.aprobar, observacion);
    res.json({ mensaje: req.body.aprobar ? 'Entrega aprobada: avisamos a los herederos' : 'Entrega rechazada: avisamos a los herederos' });
  } catch (error) {
    responderError(error, res, 'registrar la decisión');
  }
}
