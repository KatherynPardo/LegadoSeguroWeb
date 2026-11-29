// Controlador de "Mensajes y llave": mensajes póstumos (M8) y cajas cifradas con llave compartida (M7). Con sesión de propietario.

import { Request, Response } from 'express';
import { crearMensaje, eliminarMensaje, listarMensajes, MAX_AUDIO, MAX_TEXTO, ReglaMensaje, verMensaje } from '../services/mensaje.service';
import { crearCaja, eliminarCaja, listarCajas, ReglaCaja } from '../services/caja.service';
import { texto } from '../utils/validar';

function responderError(error: unknown, res: Response, accion: string) {
  if (error instanceof ReglaMensaje || error instanceof ReglaCaja) {
    res.status(error.estado).json({ mensaje: error.message });
    return;
  }
  console.error(`Error al ${accion}:`, error);
  res.status(500).json({ mensaje: `Error al ${accion}` });
}

function leerId(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'Identificador no válido' });
    return null;
  }
  return id;
}

const esBase64 = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max && /^[A-Za-z0-9+/]+={0,2}$/.test(v);

// ---------- Mensajes póstumos ----------

export async function obtenerMensajes(_req: Request, res: Response) {
  try {
    res.json(await listarMensajes(res.locals.usuarioId));
  } catch (error) {
    responderError(error, res, 'listar los mensajes');
  }
}

export async function obtenerMensaje(req: Request, res: Response) {
  const id = leerId(req, res);
  if (id === null) return;
  try {
    res.json(await verMensaje(id, res.locals.usuarioId));
  } catch (error) {
    responderError(error, res, 'abrir el mensaje');
  }
}

export async function registrarMensaje(req: Request, res: Response) {
  const b = req.body;
  if (b.tipo !== 'TEXTO' && b.tipo !== 'AUDIO') {
    res.status(400).json({ mensaje: 'Elige si es una carta o un audio' });
    return;
  }
  const titulo = texto(b.titulo, 100);
  if (!titulo || titulo.length < 3) {
    res.status(400).json({ mensaje: 'Escribe un título (entre 3 y 100 caracteres)' });
    return;
  }
  const contenido = typeof b.contenido === 'string' ? b.contenido : '';
  if (b.tipo === 'TEXTO' && (contenido.trim().length < 10 || contenido.length > MAX_TEXTO)) {
    res.status(400).json({ mensaje: `La carta debe tener entre 10 y ${MAX_TEXTO} caracteres` });
    return;
  }
  if (b.tipo === 'AUDIO') {
    const partes = /^data:audio\/(webm|ogg|mp4|mpeg)(;codecs=[a-z0-9.]+)?;base64,(.+)$/.exec(contenido);
    if (!partes || !esBase64(partes[3], MAX_AUDIO)) {
      res.status(400).json({ mensaje: 'El audio no es válido o es demasiado largo (máximo un minuto y medio)' });
      return;
    }
  }
  const idBeneficiario = b.idBeneficiario === null || b.idBeneficiario === undefined ? null : Number(b.idBeneficiario);
  if (idBeneficiario !== null && (!Number.isInteger(idBeneficiario) || idBeneficiario <= 0)) {
    res.status(400).json({ mensaje: 'El destinatario no es válido' });
    return;
  }
  try {
    const id = await crearMensaje(res.locals.usuarioId, { tipo: b.tipo, titulo, contenido: b.tipo === 'TEXTO' ? contenido.trim() : contenido, idBeneficiario });
    res.status(201).json({ id, mensaje: 'Mensaje guardado y cifrado' });
  } catch (error) {
    responderError(error, res, 'guardar el mensaje');
  }
}

export async function borrarMensaje(req: Request, res: Response) {
  const id = leerId(req, res);
  if (id === null) return;
  try {
    await eliminarMensaje(id, res.locals.usuarioId);
    res.json({ mensaje: 'Mensaje eliminado' });
  } catch (error) {
    responderError(error, res, 'eliminar el mensaje');
  }
}

// ---------- Cajas cifradas (llave compartida) ----------

export async function obtenerCajas(_req: Request, res: Response) {
  try {
    res.json(await listarCajas(res.locals.usuarioId));
  } catch (error) {
    responderError(error, res, 'listar las cajas');
  }
}

export async function registrarCaja(req: Request, res: Response) {
  const b = req.body;
  const titulo = texto(b.titulo, 100);
  if (!titulo || titulo.length < 3) {
    res.status(400).json({ mensaje: 'Escribe un título (entre 3 y 100 caracteres)' });
    return;
  }
  // El servidor solo recibe el contenido YA cifrado: base64 del texto cifrado y del vector de inicio (12 bytes = 16 caracteres)
  if (!esBase64(b.contenido, 20000) || !esBase64(b.iv, 16) || b.iv.length !== 16) {
    res.status(400).json({ mensaje: 'El contenido cifrado no es válido' });
    return;
  }
  const partes = b.partes;
  if (!Array.isArray(partes) || partes.length < 2 || partes.length > 10) {
    res.status(400).json({ mensaje: 'Reparte la llave entre 2 y 10 herederos' });
    return;
  }
  const valida = partes.every((p: any) => Number.isInteger(p?.idBeneficiario) && p.idBeneficiario > 0 && typeof p.huella === 'string' && /^[0-9a-f]{64}$/.test(p.huella));
  const sinRepetir = new Set(partes.map((p: any) => p.idBeneficiario)).size === partes.length && new Set(partes.map((p: any) => p.huella)).size === partes.length;
  if (!valida || !sinRepetir) {
    res.status(400).json({ mensaje: 'Las partes de la llave no son válidas' });
    return;
  }
  if (!Number.isInteger(b.minimo) || b.minimo < 2 || b.minimo > partes.length) {
    res.status(400).json({ mensaje: `Las partes necesarias deben ser entre 2 y ${partes.length}` });
    return;
  }
  try {
    const id = await crearCaja(res.locals.usuarioId, { titulo, contenido: b.contenido, iv: b.iv, minimo: b.minimo, partes });
    res.status(201).json({ id, mensaje: 'Caja cifrada guardada' });
  } catch (error) {
    responderError(error, res, 'guardar la caja');
  }
}

export async function borrarCaja(req: Request, res: Response) {
  const id = leerId(req, res);
  if (id === null) return;
  try {
    await eliminarCaja(id, res.locals.usuarioId);
    res.json({ mensaje: 'Caja eliminada' });
  } catch (error) {
    responderError(error, res, 'eliminar la caja');
  }
}
