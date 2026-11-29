// M10 · "Sigo aquí" con un clic: el propietario confirma desde el correo de alerta que está bien, sin iniciar sesión.
// El enlace es de un solo uso y vence con el plazo de la alerta. Se compara solo su huella SHA-256.

import crypto from 'crypto';
import { pool } from '../config/database';

export class ReglaSigoAqui extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

export async function confirmarSigoAqui(token: string, ip: string | null): Promise<{ nombres: string }> {
  const huella = crypto.createHash('sha256').update(token).digest('hex');

  // Se marca y se resuelve en un solo paso: si llegan dos clics a la vez, solo uno gana
  const r = await pool.query(
    `UPDATE alerta_inactividad SET estado = 'RESUELTA', fecha_token = NOW()
     WHERE token_hash = $1 AND estado = 'ENVIADA' AND fecha_token IS NULL AND fecha_limite > NOW()
     RETURNING id_alerta, id_usuario`,
    [huella]
  );

  if (r.rows.length === 0) {
    const alerta = await pool.query('SELECT estado, fecha_token, fecha_limite <= NOW() AS vencida FROM alerta_inactividad WHERE token_hash = $1', [huella]);
    const a = alerta.rows[0];
    if (!a) throw new ReglaSigoAqui('El enlace no es válido', 404);
    if (a.fecha_token || a.estado === 'RESUELTA') throw new ReglaSigoAqui('Este enlace ya se usó: tu contador ya está al día', 409);
    throw new ReglaSigoAqui('El enlace venció. Inicia sesión en LegadoSeguro para confirmar que estás bien', 410);
  }

  const { id_alerta: idAlerta, id_usuario: idUsuario } = r.rows[0];
  // Registrar actividad reinicia el contador de inactividad, igual que un inicio de sesión
  await pool.query("INSERT INTO actividad_usuario (id_usuario, tipo_evento, ip_origen) VALUES ($1, 'SIGO_AQUI', $2)", [idUsuario, ip]);
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'SIGO_AQUI', 'alerta_inactividad', $2, 'El propietario confirmó desde el correo que sigue activo', $3)`,
    [idUsuario, idAlerta, ip]
  );
  const u = await pool.query('SELECT nombres FROM usuario WHERE id_usuario = $1', [idUsuario]);
  return { nombres: u.rows[0].nombres };
}
