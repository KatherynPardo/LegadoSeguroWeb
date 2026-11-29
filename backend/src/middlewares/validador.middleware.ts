// Middleware: exige la sesión de un validador externo (token con tipo VALIDADOR).
// Deja su correo en res.locals.correoValidador.

import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/env';

export function verificarValidador(req: Request, res: Response, next: NextFunction) {
  const cabecera = req.headers.authorization;
  if (!cabecera || !cabecera.startsWith('Bearer ')) {
    res.status(401).json({ mensaje: 'No has ingresado' });
    return;
  }
  try {
    const datos = jwt.verify(cabecera.slice(7), JWT_SECRET) as { tipo?: string; correo?: string };
    if (datos.tipo !== 'VALIDADOR' || !datos.correo) {
      res.status(401).json({ mensaje: 'Esta sesión no es de un validador' });
      return;
    }
    res.locals.correoValidador = datos.correo;
    next();
  } catch {
    res.status(401).json({ mensaje: 'Tu sesión expiró, ingresa de nuevo' });
  }
}
