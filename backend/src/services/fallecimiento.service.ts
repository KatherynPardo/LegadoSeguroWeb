// Reporte de fallecimiento: un heredero validado avisa que falleció quien lo designó. El administrador lo revisa:
// si lo aprueba, se abre el proceso de liberación sin esperar los días de inactividad; si lo rechaza, se le explica por qué.
// El propietario recibe un correo en cuanto se reporta: si está bien, basta con que inicie sesión y avise.

import { pool } from '../config/database';
import { crearProceso } from './monitoreo.service';
import { enviarCorreo } from './correo.service';

export class ReglaFallecimiento extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

// ¿Tiene el propietario un proceso de liberación en curso?
async function procesoAbierto(idUsuario: number): Promise<boolean> {
  const r = await pool.query(
    "SELECT 1 FROM proceso_liberacion WHERE id_usuario_propietario = $1 AND fecha_fin IS NULL AND estado <> 'CANCELADO' LIMIT 1",
    [idUsuario]
  );
  return r.rows.length > 0;
}

// Último reporte de este heredero y si puede reportar ahora (se muestra en su portal)
export async function estadoReporte(idBeneficiario: number) {
  const b = await pool.query('SELECT id_usuario_propietario FROM beneficiario WHERE id_beneficiario = $1', [idBeneficiario]);
  const r = await pool.query(
    `SELECT estado, fecha_reporte AS fecha, observacion FROM reporte_fallecimiento
     WHERE id_beneficiario_reportante = $1 ORDER BY fecha_reporte DESC LIMIT 1`,
    [idBeneficiario]
  );
  const ultimo = r.rows[0] ?? null;
  const abierto = b.rows[0] ? await procesoAbierto(b.rows[0].id_usuario_propietario) : false;
  return { ultimo, puedeReportar: !abierto && ultimo?.estado !== 'PENDIENTE' };
}

export type DatosReporte = { fechaFallecimiento: string; documento: string };

// HEREDERO: reporta el fallecimiento de quien lo designó. Solo un heredero ya validado (correo o DNI) puede hacerlo.
export async function reportarFallecimiento(correo: string, idBeneficiario: number, d: DatosReporte) {
  const h = await pool.query(
    `SELECT b.nombres, b.apellidos, b.id_usuario_propietario AS "idUsuario", u.nombres AS "nombreDueno", u.correo AS "correoDueno"
     FROM beneficiario b JOIN usuario u ON u.id_usuario = b.id_usuario_propietario
     WHERE b.id_beneficiario = $1 AND LOWER(b.correo) = $2 AND b.estado = 'ACTIVO' AND b.correo_verificado = TRUE`,
    [idBeneficiario, correo]
  );
  if (h.rows.length === 0) throw new ReglaFallecimiento('No encontramos tu designación', 404);
  const x = h.rows[0];

  const { puedeReportar } = await estadoReporte(idBeneficiario);
  if (!puedeReportar) throw new ReglaFallecimiento('Ya hay un reporte en revisión o un proceso de liberación en curso', 409);

  const nuevo = await pool.query(
    `INSERT INTO reporte_fallecimiento (id_beneficiario_reportante, fecha_fallecimiento, documentacion_adjunta)
     VALUES ($1, $2, $3) RETURNING id_reporte`,
    [idBeneficiario, d.fechaFallecimiento, d.documento]
  );
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
     VALUES ($1, 'REPORTAR_FALLECIMIENTO', 'reporte_fallecimiento', $2, $3)`,
    [x.idUsuario, nuevo.rows[0].id_reporte, `${x.nombres} ${x.apellidos} reportó el fallecimiento del titular (acta ${d.documento})`]
  );

  // Protección ante un reporte falso: el titular se entera de inmediato
  try {
    await enviarCorreo(
      x.correoDueno,
      'LegadoSeguro: se reportó tu fallecimiento',
      `Hola ${x.nombreDueno},\n\nUno de tus herederos reportó tu fallecimiento y el reporte está en revisión.\n\n` +
      'Si estás bien, inicia sesión en LegadoSeguro: el administrador verá tu ingreso posterior al reporte y lo rechazará. ' +
      'Si se llegara a abrir un proceso de liberación, también podrás cancelarlo desde tu cuenta.'
    );
  } catch (error) {
    console.error('No se pudo avisar al titular del reporte de fallecimiento', error);
  }
}

// ADMINISTRADOR: todos los reportes, primero los pendientes
export async function listarReportes() {
  const r = await pool.query(
    `SELECT rf.id_reporte AS id, rf.estado, rf.fecha_reporte AS "fechaReporte", rf.fecha_fallecimiento AS "fechaFallecimiento",
            rf.documentacion_adjunta AS documento, rf.observacion, rf.fecha_revision AS "fechaRevision",
            b.nombres || ' ' || b.apellidos AS heredero, b.correo AS "correoHeredero", b.parentesco,
            u.id_usuario AS "idTitular", u.nombres || ' ' || u.apellidos AS titular, u.dni AS "dniTitular",
            (SELECT MAX(a.fecha_actividad) FROM actividad_usuario a WHERE a.id_usuario = u.id_usuario) AS "ultimoAcceso",
            EXISTS (SELECT 1 FROM regla_liberacion rl WHERE rl.id_usuario = u.id_usuario AND rl.estado = 'ACTIVA') AS "tieneRegla",
            (SELECT p.id_proceso FROM proceso_liberacion p WHERE p.id_reporte_origen = rf.id_reporte) AS "idProceso"
     FROM reporte_fallecimiento rf
     JOIN beneficiario b ON b.id_beneficiario = rf.id_beneficiario_reportante
     JOIN usuario u ON u.id_usuario = b.id_usuario_propietario
     ORDER BY (rf.estado <> 'PENDIENTE'), rf.fecha_reporte DESC`
  );
  return r.rows;
}

async function reportePendiente(idReporte: number) {
  const r = await pool.query(
    `SELECT rf.id_reporte, b.nombres, b.correo, b.id_beneficiario, u.id_usuario, u.nombres AS "nombreDueno", u.apellidos AS "apellidoDueno"
     FROM reporte_fallecimiento rf
     JOIN beneficiario b ON b.id_beneficiario = rf.id_beneficiario_reportante
     JOIN usuario u ON u.id_usuario = b.id_usuario_propietario
     WHERE rf.id_reporte = $1 AND rf.estado = 'PENDIENTE'`,
    [idReporte]
  );
  if (r.rows.length === 0) throw new ReglaFallecimiento('El reporte no existe o ya fue revisado', 409);
  return r.rows[0];
}

// Aprobar: abre el proceso de liberación con la regla del titular (los herederos confirman como siempre y el titular puede cancelarlo)
export async function aprobarReporte(idReporte: number, idAdmin: number, ip: string | null) {
  const x = await reportePendiente(idReporte);
  const regla = await pool.query("SELECT id_regla FROM regla_liberacion WHERE id_usuario = $1 AND estado = 'ACTIVA' LIMIT 1", [x.id_usuario]);
  if (regla.rows.length === 0) throw new ReglaFallecimiento('El titular no tiene una regla de liberación activa: no se puede abrir el proceso', 409);
  if (await procesoAbierto(x.id_usuario)) throw new ReglaFallecimiento('El titular ya tiene un proceso de liberación en curso', 409);

  const marcado = await pool.query(
    `UPDATE reporte_fallecimiento SET estado = 'APROBADO', id_usuario_revisor = $2, fecha_revision = NOW()
     WHERE id_reporte = $1 AND estado = 'PENDIENTE' RETURNING id_reporte`,
    [idReporte, idAdmin]
  );
  if (marcado.rows.length === 0) throw new ReglaFallecimiento('El reporte ya fue revisado', 409);
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'APROBAR_REPORTE', 'reporte_fallecimiento', $2, $3, $4)`,
    [idAdmin, idReporte, `Reporte de fallecimiento de ${x.nombreDueno} ${x.apellidoDueno} aprobado`, ip]
  );

  return crearProceso(
    x.id_usuario, regla.rows[0].id_regla,
    'Fallecimiento reportado por un heredero y revisado por el administrador',
    `Se abrió el proceso por el reporte de fallecimiento N.° ${idReporte}`,
    idReporte
  );
}

// Rechazar: el heredero ve el motivo en su portal y lo recibe por correo
export async function rechazarReporte(idReporte: number, observacion: string, idAdmin: number, ip: string | null) {
  const x = await reportePendiente(idReporte);
  await pool.query(
    `UPDATE reporte_fallecimiento SET estado = 'RECHAZADO', id_usuario_revisor = $2, fecha_revision = NOW(), observacion = $3
     WHERE id_reporte = $1`,
    [idReporte, idAdmin, observacion]
  );
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'RECHAZAR_REPORTE', 'reporte_fallecimiento', $2, $3, $4)`,
    [idAdmin, idReporte, `Reporte de fallecimiento de ${x.nombreDueno} ${x.apellidoDueno} rechazado`, ip]
  );
  try {
    await enviarCorreo(
      x.correo,
      'LegadoSeguro: revisamos tu reporte',
      `Hola ${x.nombres},\n\nRevisamos tu reporte y no pudimos aprobarlo por este motivo:\n\n${observacion}\n\n` +
      'Puedes enviar un nuevo reporte desde tu espacio de heredero cuando tengas la información correcta.'
    );
  } catch (error) {
    console.error('No se pudo avisar al heredero del rechazo del reporte', error);
  }
}
