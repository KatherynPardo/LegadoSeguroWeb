// Controlador de "Sigo aquí" (M10): ruta pública, protegida por el enlace de un solo uso.

import { Request, Response } from 'express';
import { confirmarSigoAqui, ReglaSigoAqui } from '../services/sigo-aqui.service';
import { obtenerIp } from '../utils/ip';

// POST /api/sigo-aqui  { token }
export async function confirmar(req: Request, res: Response) {
  const token = typeof req.body.token === 'string' ? req.body.token : '';
  if (!/^[0-9a-f]{64}$/.test(token)) {
    res.status(400).json({ mensaje: 'El enlace no es válido' });
    return;
  }
  try {
    const { nombres } = await confirmarSigoAqui(token, obtenerIp(req));
    res.json({ mensaje: `Gracias, ${nombres}. Confirmamos que estás bien y reiniciamos tu contador de inactividad.` });
  } catch (error) {
    if (error instanceof ReglaSigoAqui) {
      res.status(error.estado).json({ mensaje: error.message });
      return;
    }
    console.error('Error al confirmar "sigo aquí":', error);
    res.status(500).json({ mensaje: 'Error al confirmar' });
  }
}
