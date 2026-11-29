// Validador externo: una persona de confianza que el propietario elige (por ejemplo, su abogado o notario).
// Si la regla lo exige, al liberarse el legado los activos FINANCIEROS quedan en PENDIENTE_VALIDADOR
// y solo se entregan cuando el validador los aprueba desde su propio portal (correo + código, sin contraseña).
// Si los rechaza, esas entregas quedan RECHAZADA; los activos digitales se entregan igual.

import jwt from 'jsonwebtoken';
import { pool } from '../config/database';
import { FRONTEND_URL, JWT_SECRET } from '../config/env';
import { enviarCorreo } from './correo.service';
import { enviarCodigo, validarCodigo } from './verificacion.service';
import { notificar } from './notificacion.service';

export class ReglaValidador extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

export type DatosValidador = { nombres: string; correo: string; telefono: string | null };

// ---------- Propietario: su validador ----------

export async function obtenerValidador(idUsuario: number) {
  const r = await pool.query(
    "SELECT nombres, correo, telefono FROM validador_externo WHERE id_usuario_propietario = $1 AND estado = 'ACTIVO' LIMIT 1",
    [idUsuario]
  );
  return r.rows[0] ?? null;
}

// Cada propietario tiene un solo validador activo: si ya tenía uno, se reemplaza (el anterior queda INACTIVO)
export async function guardarValidador(idUsuario: number, d: DatosValidador) {
  const propio = await pool.query('SELECT 1 FROM usuario WHERE id_usuario = $1 AND LOWER(correo) = $2', [idUsuario, d.correo]);
  if (propio.rows.length > 0) throw new ReglaValidador('El validador debe ser otra persona: no puedes usar tu propio correo', 400);

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const actual = await cliente.query(
      "SELECT id_validador, correo FROM validador_externo WHERE id_usuario_propietario = $1 AND estado = 'ACTIVO' LIMIT 1",
      [idUsuario]
    );
    if (actual.rows[0] && actual.rows[0].correo === d.correo) {
      await cliente.query('UPDATE validador_externo SET nombres = $2, telefono = $3 WHERE id_validador = $1', [actual.rows[0].id_validador, d.nombres, d.telefono]);
    } else {
      await cliente.query("UPDATE validador_externo SET estado = 'INACTIVO' WHERE id_usuario_propietario = $1 AND estado = 'ACTIVO'", [idUsuario]);
      await cliente.query(
        'INSERT INTO validador_externo (id_usuario_propietario, nombres, correo, telefono) VALUES ($1, $2, $3, $4)',
        [idUsuario, d.nombres, d.correo, d.telefono]
      );
    }
    await cliente.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, descripcion) VALUES ($1, 'GUARDAR_VALIDADOR', 'validador_externo', $2)`,
      [idUsuario, `Validador externo: ${d.nombres}`]
    );
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

// ---------- Al liberar: se pide la validación ----------

// Si el proceso dejó entregas financieras esperando, se crea la validación y se avisa al validador del propietario
export async function solicitarValidacion(idProceso: number): Promise<void> {
  const pendientes = await pool.query("SELECT 1 FROM entrega WHERE id_proceso = $1 AND estado = 'PENDIENTE_VALIDADOR' LIMIT 1", [idProceso]);
  if (pendientes.rows.length === 0) return;

  const v = await pool.query(
    `SELECT v.id_validador, v.nombres, v.correo, u.nombres || ' ' || u.apellidos AS titular
     FROM proceso_liberacion p
     JOIN validador_externo v ON v.id_usuario_propietario = p.id_usuario_propietario AND v.estado = 'ACTIVO'
     JOIN usuario u ON u.id_usuario = p.id_usuario_propietario
     WHERE p.id_proceso = $1 LIMIT 1`,
    [idProceso]
  );
  if (v.rows.length === 0) {
    console.error(`Proceso ${idProceso}: hay entregas que esperan al validador, pero el propietario no tiene validador activo`);
    return;
  }
  const x = v.rows[0];
  await pool.query(
    `INSERT INTO validacion_externa (id_proceso, id_validador)
     SELECT $1, $2 WHERE NOT EXISTS (SELECT 1 FROM validacion_externa WHERE id_proceso = $1)`,
    [idProceso, x.id_validador]
  );
  await enviarCorreo(
    x.correo,
    'LegadoSeguro: te pedimos validar una entrega',
    `Hola ${x.nombres},\n\n${x.titular} te eligió como validador externo de su legado digital. ` +
    'Se liberó su legado y hay activos financieros que esperan tu revisión antes de entregarse a sus herederos.\n\n' +
    `Entra a ${FRONTEND_URL}/validador con este mismo correo: te enviaremos un código para ingresar.`
  );
}

// ---------- Portal del validador ----------

export async function enviarCodigoValidador(correo: string): Promise<void> {
  const v = await pool.query("SELECT 1 FROM validador_externo WHERE LOWER(correo) = $1 AND estado = 'ACTIVO' LIMIT 1", [correo]);
  if (v.rows.length === 0) return; // no se revela si el correo es de un validador
  await enviarCodigo('VALIDADOR', correo, null, 'Usa este código para entrar al portal del validador de LegadoSeguro.');
}

export async function entrarValidador(correo: string, codigo: string) {
  if (!(await validarCodigo('VALIDADOR', correo, codigo))) return null;
  const v = await pool.query("SELECT nombres FROM validador_externo WHERE LOWER(correo) = $1 AND estado = 'ACTIVO' LIMIT 1", [correo]);
  if (v.rows.length === 0) return null;
  // El token dice que es un VALIDADOR: no sirve en las pantallas del propietario ni del heredero
  const token = jwt.sign({ tipo: 'VALIDADOR', correo }, JWT_SECRET, { expiresIn: '4h' });
  return { token, validador: { correo, nombres: v.rows[0].nombres } };
}

// Validaciones que le tocan a este correo, con lo que necesita para decidir (sin datos cifrados de los activos)
export async function solicitudesDelValidador(correo: string) {
  const r = await pool.query(
    `SELECT ve.id_validacion AS id, ve.resultado, ve.fecha, ve.observacion,
            u.nombres || ' ' || u.apellidos AS titular, u.dni AS "dniTitular",
            p.id_proceso AS "idProceso", p.motivo, p.fecha_inicio AS "fechaInicio", p.fecha_fin AS "fechaLiberacion",
            rf.fecha_fallecimiento AS "fechaFallecimiento", rf.documentacion_adjunta AS "actaDefuncion"
     FROM validacion_externa ve
     JOIN validador_externo v ON v.id_validador = ve.id_validador
     JOIN proceso_liberacion p ON p.id_proceso = ve.id_proceso
     JOIN usuario u ON u.id_usuario = p.id_usuario_propietario
     LEFT JOIN reporte_fallecimiento rf ON rf.id_reporte = p.id_reporte_origen
     WHERE LOWER(v.correo) = $1
     ORDER BY (ve.resultado <> 'PENDIENTE'), p.fecha_fin DESC`,
    [correo]
  );

  const lista = [];
  for (const s of r.rows) {
    const entregas = await pool.query(
      `SELECT a.nombre AS activo, t.nombre AS tipo, ef.nombre AS banco, e.estado,
              b.nombres || ' ' || b.apellidos AS heredero, b.parentesco,
              (vb.dni_validado IS TRUE) AS "dniValidado", (vb.selfie_cifrada IS NOT NULL) AS "selfie"
       FROM entrega e
       JOIN activo_digital a ON a.id_activo = e.id_activo
       JOIN tipo_activo t ON t.id_tipo = a.id_tipo
       LEFT JOIN entidad_financiera ef ON ef.id_entidad = a.id_entidad
       JOIN beneficiario b ON b.id_beneficiario = e.id_beneficiario
       LEFT JOIN verificacion_beneficiario vb ON vb.id_proceso = e.id_proceso AND vb.id_beneficiario = e.id_beneficiario
       WHERE e.id_proceso = $1 AND t.categoria_sensibilidad = 'FINANCIERA'
       ORDER BY b.nombres, a.nombre`,
      [s.idProceso]
    );
    lista.push({ ...s, entregas: entregas.rows });
  }
  return lista;
}

// Aprueba o rechaza las entregas financieras retenidas de un proceso y avisa a los herederos afectados
export async function decidirValidacion(correo: string, idValidacion: number, aprobar: boolean, observacion: string | null) {
  const cliente = await pool.connect();
  let idProceso = 0;
  let titular = '';
  try {
    await cliente.query('BEGIN');
    const r = await cliente.query(
      `UPDATE validacion_externa ve SET resultado = $3, fecha = NOW(), observacion = $4
       FROM validador_externo v
       WHERE ve.id_validacion = $1 AND v.id_validador = ve.id_validador AND LOWER(v.correo) = $2 AND ve.resultado = 'PENDIENTE'
       RETURNING ve.id_proceso`,
      [idValidacion, correo, aprobar ? 'APROBADA' : 'RECHAZADA', observacion]
    );
    if (r.rows.length === 0) throw new ReglaValidador('La validación no existe o ya fue decidida', 409);
    idProceso = r.rows[0].id_proceso;

    await cliente.query(
      "UPDATE entrega SET estado = $2, fecha_autorizacion = NOW() WHERE id_proceso = $1 AND estado = 'PENDIENTE_VALIDADOR'",
      [idProceso, aprobar ? 'AUTORIZADA' : 'RECHAZADA']
    );
    const p = await cliente.query(
      `SELECT u.id_usuario, u.nombres || ' ' || u.apellidos AS titular FROM proceso_liberacion p
       JOIN usuario u ON u.id_usuario = p.id_usuario_propietario WHERE p.id_proceso = $1`,
      [idProceso]
    );
    titular = p.rows[0].titular;
    await cliente.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
       VALUES ($1, $2, 'validacion_externa', $3, $4)`,
      [p.rows[0].id_usuario, aprobar ? 'APROBAR_VALIDACION' : 'RECHAZAR_VALIDACION', idValidacion,
        `El validador externo ${aprobar ? 'aprobó' : 'rechazó'} la entrega de los activos financieros${observacion ? ': ' + observacion : ''}`]
    );
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }

  const herederos = await pool.query(
    `SELECT DISTINCT b.id_beneficiario, b.nombres, b.correo FROM entrega e
     JOIN beneficiario b ON b.id_beneficiario = e.id_beneficiario
     JOIN activo_digital a ON a.id_activo = e.id_activo JOIN tipo_activo t ON t.id_tipo = a.id_tipo
     WHERE e.id_proceso = $1 AND t.categoria_sensibilidad = 'FINANCIERA'`,
    [idProceso]
  );
  for (const h of herederos.rows) {
    await notificar(
      { idBeneficiario: h.id_beneficiario, correo: h.correo },
      idProceso,
      aprobar ? 'LegadoSeguro: se aprobó la entrega de los activos financieros' : 'LegadoSeguro: el validador no aprobó los activos financieros',
      aprobar
        ? `Hola ${h.nombres}, el validador externo aprobó la entrega de los activos financieros del legado de ${titular}. Entra a tu espacio de heredero para verlos.`
        : `Hola ${h.nombres}, el validador externo no aprobó la entrega de los activos financieros del legado de ${titular}. Motivo: ${observacion}. Los activos digitales siguen disponibles en tu espacio de heredero.`
    );
  }
}
