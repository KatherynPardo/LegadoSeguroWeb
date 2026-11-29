// Bandejas del administrador: pagos recibidos con Niubiz y hojas del libro de reclamaciones.

import { pool } from '../config/database';
import { SMTP_HOST } from '../config/env';
import { enviarCorreo } from './correo.service';

// Plazo legal para responder un reclamo: 15 días hábiles (no cuenta sábados ni domingos; los feriados no se descuentan)
export const DIAS_HABILES_RESPUESTA = 15;

export function sumarDiasHabiles(desde: Date, dias: number): Date {
  const f = new Date(desde);
  let contados = 0;
  while (contados < dias) {
    f.setDate(f.getDate() + 1);
    const d = f.getDay();
    if (d !== 0 && d !== 6) contados++;
  }
  return f;
}

export class ReglaBandeja extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

// Pagos de todos los usuarios, del más reciente al más antiguo (los pendientes de Niubiz no se muestran)
export async function listarPagos() {
  const r = await pool.query(
    `SELECT p.numero_pedido AS "numeroPedido", p.fecha_pago AS fecha, p.monto::float8 AS monto, p.estado,
            p.codigo_accion AS "codigoAccion", p.descripcion_accion AS "descripcionAccion",
            p.tarjeta_enmascarada AS tarjeta, p.tipo_comprobante AS "tipoComprobante",
            CASE WHEN p.serie IS NULL THEN NULL ELSE p.serie || '-' || LPAD(p.numero_comprobante::text, 8, '0') END AS comprobante,
            pl.nombre AS plan, u.nombres || ' ' || u.apellidos AS usuario, u.correo
     FROM pago p
     JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
     JOIN plan pl ON pl.id_plan = s.id_plan
     JOIN usuario u ON u.id_usuario = s.id_usuario
     WHERE p.estado NOT IN ('PENDIENTE', 'PROCESANDO')
     ORDER BY p.fecha_pago DESC
     LIMIT 200`
  );
  const total = r.rows.filter(x => x.estado === 'COMPLETADO').reduce((suma, x) => suma + x.monto, 0);
  return { pagos: r.rows, totalAprobado: Math.round(total * 100) / 100 };
}

// Hojas del libro de reclamaciones con su fecha límite de respuesta
export async function listarReclamos() {
  const r = await pool.query(
    `SELECT id_reclamo AS id, codigo, tipo, nombres, apellidos, tipo_documento AS "tipoDocumento", documento,
            correo, telefono, direccion, monto::float8 AS monto, detalle, pedido, estado, respuesta,
            fecha_registro AS "fechaRegistro", fecha_respuesta AS "fechaRespuesta"
     FROM reclamo ORDER BY (estado = 'RESUELTO'), fecha_registro DESC`
  );
  return r.rows.map(x => ({ ...x, fechaLimite: sumarDiasHabiles(new Date(x.fechaRegistro), DIAS_HABILES_RESPUESTA) }));
}

async function auditar(idAdmin: number, accion: string, idReclamo: number, descripcion: string, ip: string | null) {
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, $2, 'reclamo', $3, $4, $5)`,
    [idAdmin, accion, idReclamo, descripcion, ip]
  );
}

// Marca que el reclamo se está atendiendo
export async function atenderReclamo(idReclamo: number, idAdmin: number, ip: string | null) {
  const r = await pool.query(
    "UPDATE reclamo SET estado = 'EN_PROCESO' WHERE id_reclamo = $1 AND estado = 'REGISTRADO' RETURNING codigo",
    [idReclamo]
  );
  if (r.rows.length === 0) throw new ReglaBandeja('El reclamo no existe o ya se está atendiendo', 409);
  await auditar(idAdmin, 'ATENDER_RECLAMO', idReclamo, `Hoja ${r.rows[0].codigo} en proceso`, ip);
}

// Guarda la respuesta, cierra el reclamo y se la envía al consumidor por correo
export async function responderReclamo(idReclamo: number, respuesta: string, idAdmin: number, ip: string | null) {
  const r = await pool.query(
    `UPDATE reclamo SET respuesta = $2, estado = 'RESUELTO', fecha_respuesta = NOW()
     WHERE id_reclamo = $1 AND estado <> 'RESUELTO'
     RETURNING codigo, nombres, correo, tipo`,
    [idReclamo, respuesta]
  );
  if (r.rows.length === 0) throw new ReglaBandeja('El reclamo no existe o ya fue respondido', 409);
  const h = r.rows[0];
  await auditar(idAdmin, 'RESPONDER_RECLAMO', idReclamo, `Hoja ${h.codigo} respondida`, ip);

  // La respuesta ya quedó guardada: si el correo falla, se avisa en pantalla
  let correoEnviado = false;
  try {
    await enviarCorreo(
      h.correo,
      `Respuesta a tu hoja de reclamación ${h.codigo}`,
      `Hola ${h.nombres},\n\nEsta es nuestra respuesta a tu ${h.tipo === 'RECLAMO' ? 'reclamo' : 'queja'} ${h.codigo}:\n\n${respuesta}\n\n` +
      'Gracias por ayudarnos a mejorar. Si no estás conforme, puedes acudir al Indecopi.'
    );
    correoEnviado = Boolean(SMTP_HOST);
  } catch (error) {
    console.error('No se pudo enviar la respuesta del reclamo', h.codigo, error);
  }
  return { correoEnviado };
}
