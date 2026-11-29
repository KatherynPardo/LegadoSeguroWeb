// M8 · Mensaje póstumo: el propietario deja una carta o un audio para sus herederos.
// Se guarda cifrado (AES-256-GCM, como los demás datos sensibles) y solo se entrega cuando el proceso queda LIBERADO.

import { pool } from '../config/database';
import { cifrar, descifrar } from '../utils/cifrado';

export const MAX_MENSAJES = 10;
export const MAX_TEXTO = 5000;
export const MAX_AUDIO = 900000; // caracteres del audio en base64 (unos 650 KB: más de un minuto y medio de voz)

export class ReglaMensaje extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

export type DatosMensaje = { tipo: 'TEXTO' | 'AUDIO'; titulo: string; contenido: string; idBeneficiario: number | null };

// Lista sin el contenido (la carta o el audio se piden uno por uno)
export async function listarMensajes(idUsuario: number) {
  const r = await pool.query(
    `SELECT m.id_mensaje AS id, m.tipo, m.titulo, m.fecha_registro AS fecha, m.id_beneficiario AS "idBeneficiario",
            COALESCE(b.nombres || ' ' || b.apellidos, 'Todos mis herederos') AS para
     FROM mensaje_postumo m LEFT JOIN beneficiario b ON b.id_beneficiario = m.id_beneficiario
     WHERE m.id_usuario = $1 ORDER BY m.fecha_registro DESC`,
    [idUsuario]
  );
  return r.rows;
}

export async function verMensaje(idMensaje: number, idUsuario: number) {
  const r = await pool.query(
    'SELECT tipo, titulo, contenido_cifrado FROM mensaje_postumo WHERE id_mensaje = $1 AND id_usuario = $2',
    [idMensaje, idUsuario]
  );
  if (r.rows.length === 0) throw new ReglaMensaje('El mensaje no existe', 404);
  const m = r.rows[0];
  return { tipo: m.tipo, titulo: m.titulo, contenido: descifrar(m.contenido_cifrado) };
}

export async function crearMensaje(idUsuario: number, d: DatosMensaje): Promise<number> {
  const total = await pool.query('SELECT COUNT(*)::int AS n FROM mensaje_postumo WHERE id_usuario = $1', [idUsuario]);
  if (total.rows[0].n >= MAX_MENSAJES) throw new ReglaMensaje(`Puedes dejar hasta ${MAX_MENSAJES} mensajes`, 409);

  if (d.idBeneficiario !== null) {
    const b = await pool.query(
      "SELECT 1 FROM beneficiario WHERE id_beneficiario = $1 AND id_usuario_propietario = $2 AND estado = 'ACTIVO'",
      [d.idBeneficiario, idUsuario]
    );
    if (b.rows.length === 0) throw new ReglaMensaje('Ese heredero no es tuyo', 400);
  }

  const r = await pool.query(
    `INSERT INTO mensaje_postumo (id_usuario, id_beneficiario, tipo, titulo, contenido_cifrado)
     VALUES ($1, $2, $3, $4, $5) RETURNING id_mensaje`,
    [idUsuario, d.idBeneficiario, d.tipo, d.titulo, cifrar(d.contenido)]
  );
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
     VALUES ($1, 'CREAR_MENSAJE', 'mensaje_postumo', $2, $3)`,
    [idUsuario, r.rows[0].id_mensaje, `Mensaje póstumo (${d.tipo === 'AUDIO' ? 'audio' : 'carta'}): ${d.titulo}`]
  );
  return r.rows[0].id_mensaje;
}

export async function eliminarMensaje(idMensaje: number, idUsuario: number) {
  const r = await pool.query('DELETE FROM mensaje_postumo WHERE id_mensaje = $1 AND id_usuario = $2 RETURNING titulo', [idMensaje, idUsuario]);
  if (r.rows.length === 0) throw new ReglaMensaje('El mensaje no existe', 404);
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
     VALUES ($1, 'ELIMINAR_MENSAJE', 'mensaje_postumo', $2, $3)`,
    [idUsuario, idMensaje, `Mensaje póstumo eliminado: ${r.rows[0].titulo}`]
  );
}

// Para el heredero, cuando el legado ya se liberó: los mensajes para todos y los dirigidos a él
export async function mensajesParaHeredero(idUsuario: number, idBeneficiario: number) {
  const r = await pool.query(
    `SELECT tipo, titulo, contenido_cifrado, fecha_registro AS fecha FROM mensaje_postumo
     WHERE id_usuario = $1 AND (id_beneficiario IS NULL OR id_beneficiario = $2) ORDER BY fecha_registro`,
    [idUsuario, idBeneficiario]
  );
  return r.rows.map(m => ({ tipo: m.tipo, titulo: m.titulo, fecha: m.fecha, contenido: descifrar(m.contenido_cifrado) }));
}
