// Servicio de administración: consulta de usuarios y de la auditoría de la plataforma.

import { pool } from '../config/database';
import { notificar } from './notificacion.service';

export async function listarUsuarios() {
  const resultado = await pool.query(
    `SELECT u.id_usuario AS id, u.nombres, u.apellidos, u.correo, u.dni, r.nombre AS rol,
            u.estado, u.fecha_registro AS "fechaRegistro", u.ip_registro AS "ipRegistro",
            (SELECT COUNT(*)::int FROM activo_digital a WHERE a.id_usuario = u.id_usuario) AS activos,
            (SELECT MAX(fecha_actividad) FROM actividad_usuario x
              WHERE x.id_usuario = u.id_usuario AND x.tipo_evento = 'INICIO_SESION') AS "ultimoAcceso"
     FROM usuario u
     JOIN rol r ON r.id_rol = u.id_rol
     ORDER BY u.fecha_registro DESC`
  );
  return resultado.rows;
}

// Últimas acciones registradas, con quién las hizo y desde qué IP
export async function listarAuditoria() {
  const resultado = await pool.query(
    `SELECT a.id_auditoria AS id, a.fecha, a.accion, a.entidad, a.descripcion,
            a.ip_origen AS "ipOrigen",
            COALESCE(u.nombres || ' ' || u.apellidos, 'Sistema') AS usuario
     FROM auditoria a
     LEFT JOIN usuario u ON u.id_usuario = a.id_usuario
     ORDER BY a.fecha DESC, a.id_auditoria DESC
     LIMIT 100`
  );
  return resultado.rows;
}

// Activa o desactiva una cuenta y deja el cambio en la auditoría. Un usuario inactivo ya no puede iniciar sesión.
export async function cambiarEstado(idUsuario: number, estado: 'ACTIVO' | 'INACTIVO', idAdmin: number, ip: string | null) {
  const resultado = await pool.query(
    'UPDATE usuario SET estado = $1 WHERE id_usuario = $2 RETURNING id_usuario',
    [estado, idUsuario]
  );
  if (resultado.rows.length === 0) return false;

  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, $2, 'usuario', $3, $4, $5)`,
    [
      idAdmin,
      estado === 'ACTIVO' ? 'ACTIVAR_USUARIO' : 'DESACTIVAR_USUARIO',
      idUsuario,
      `Cuenta ${estado === 'ACTIVO' ? 'activada' : 'desactivada'} por el administrador`,
      ip
    ]
  );
  return true;
}

// Alertas de inactividad enviadas, de la más reciente a la más antigua
export async function listarAlertas() {
  const r = await pool.query(
    `SELECT al.id_alerta AS id, u.nombres || ' ' || u.apellidos AS usuario, u.correo,
            rl.dias_inactividad AS "diasInactividad", al.fecha_alerta AS "fechaAlerta",
            al.fecha_limite AS "fechaLimite", al.estado
     FROM alerta_inactividad al
     JOIN usuario u ON u.id_usuario = al.id_usuario
     JOIN regla_liberacion rl ON rl.id_regla = al.id_regla
     ORDER BY al.id_alerta DESC LIMIT 50`
  );
  return r.rows;
}

// Solo para pruebas: hace que el plazo de una alerta venza ya, para ver el proceso sin esperar los días
export async function adelantarAlerta(idAlerta: number, idAdmin: number, ip: string | null): Promise<boolean> {
  const r = await pool.query(
    "UPDATE alerta_inactividad SET fecha_limite = NOW() WHERE id_alerta = $1 AND estado = 'ENVIADA' RETURNING id_alerta",
    [idAlerta]
  );
  if (r.rows.length === 0) return false;

  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'ADELANTAR_ALERTA', 'alerta_inactividad', $2, 'El administrador adelantó el vencimiento de una alerta (prueba)', $3)`,
    [idAdmin, idAlerta, ip]
  );
  return true;
}

// Procesos en la espera final (EN_ESPERA): cuándo terminaría la espera y si hay objeciones abiertas
export async function listarProcesosEnEspera() {
  const r = await pool.query(
    `SELECT p.id_proceso AS id, u.nombres || ' ' || u.apellidos AS usuario, u.correo,
            p.fecha_espera AS "fechaEspera", rl.dias_periodo_espera AS "diasEspera",
            p.fecha_espera + make_interval(days => rl.dias_periodo_espera) AS "liberaDesde",
            (SELECT COUNT(DISTINCT c.id_beneficiario)::int FROM confirmacion_beneficiario c
              WHERE c.id_proceso = p.id_proceso AND c.resultado = 'CONFIRMADA') AS confirmaron,
            EXISTS (SELECT 1 FROM objecion o WHERE o.id_proceso = p.id_proceso AND o.estado = 'ABIERTA') AS objetado
     FROM proceso_liberacion p
     JOIN usuario u ON u.id_usuario = p.id_usuario_propietario
     JOIN regla_liberacion rl ON rl.id_regla = p.id_regla
     WHERE p.estado = 'EN_ESPERA' AND p.fecha_fin IS NULL
     ORDER BY p.id_proceso DESC`
  );
  return r.rows;
}

// Solo para pruebas y la demostración: hace que la espera final de un proceso termine ya, para ver la
// liberación sin esperar los días de la regla. La liberación misma la hace el monitoreo (y respeta las objeciones).
export async function adelantarEspera(idProceso: number, idAdmin: number, ip: string | null): Promise<boolean> {
  const r = await pool.query(
    `UPDATE proceso_liberacion p SET fecha_espera = NOW() - make_interval(days => rl.dias_periodo_espera)
     FROM regla_liberacion rl
     WHERE rl.id_regla = p.id_regla AND p.id_proceso = $1 AND p.estado = 'EN_ESPERA' AND p.fecha_fin IS NULL
     RETURNING p.id_proceso`,
    [idProceso]
  );
  if (r.rows.length === 0) return false;

  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'ADELANTAR_ESPERA', 'proceso_liberacion', $2, 'El administrador adelantó el fin de la espera final (prueba)', $3)`,
    [idAdmin, idProceso, ip]
  );
  return true;
}

// ---------------------------------------------------------------
// Objeciones: el administrador las resuelve cuando el titular no puede hacerlo
// (falleció o no responde). Sin esto, una objeción abierta bloquearía la liberación para siempre.
// ---------------------------------------------------------------

export async function listarObjeciones() {
  const r = await pool.query(
    `SELECT o.id_objecion AS id, o.id_proceso AS "idProceso", p.estado AS "estadoProceso", p.fecha_fin IS NOT NULL AS "procesoCerrado",
            COALESCE(b.nombres || ' ' || b.apellidos, 'El propietario') AS autor, b.correo AS "correoAutor", b.parentesco,
            u.nombres || ' ' || u.apellidos AS titular, u.correo AS "correoTitular",
            o.motivo, o.estado, o.fecha, o.fecha_resolucion AS "fechaResolucion",
            (SELECT MAX(a.fecha_actividad) FROM actividad_usuario a WHERE a.id_usuario = u.id_usuario) AS "ultimoAcceso",
            EXISTS (SELECT 1 FROM reporte_fallecimiento rf JOIN beneficiario bf ON bf.id_beneficiario = rf.id_beneficiario_reportante
                    WHERE bf.id_usuario_propietario = u.id_usuario AND rf.estado = 'APROBADO') AS "fallecimientoAprobado",
            (SELECT x.descripcion FROM auditoria x WHERE x.entidad = 'objecion' AND x.id_entidad = o.id_objecion
               AND x.accion IN ('RESOLVER_OBJECION', 'RESOLVER_OBJECION_ADMIN') ORDER BY x.id_auditoria DESC LIMIT 1) AS resolucion
     FROM objecion o
     JOIN proceso_liberacion p ON p.id_proceso = o.id_proceso
     JOIN usuario u ON u.id_usuario = p.id_usuario_propietario
     LEFT JOIN beneficiario b ON b.id_beneficiario = o.id_beneficiario
     ORDER BY (o.estado <> 'ABIERTA'), o.fecha DESC`
  );
  return r.rows;
}

export type DecisionObjecion = 'DESESTIMAR' | 'CANCELAR_PROCESO';

// DESESTIMAR: la objeción queda resuelta y el proceso sigue (el heredero puede volver a confirmar).
// CANCELAR_PROCESO: se le da la razón al heredero: el proceso se cancela y se cierran sus objeciones abiertas.
// Devuelve null si la objeción no existe, ya está resuelta o su proceso ya terminó.
export async function resolverObjecionAdmin(
  idObjecion: number, decision: DecisionObjecion, nota: string, idAdmin: number, ip: string | null
): Promise<string | null> {
  const cliente = await pool.connect();
  let datos: any;
  let avisar: { id_beneficiario: number; nombres: string; correo: string }[] = [];
  try {
    await cliente.query('BEGIN');
    const r = await cliente.query(
      `SELECT o.id_objecion, o.id_proceso, o.id_beneficiario, u.nombres || ' ' || u.apellidos AS titular
       FROM objecion o
       JOIN proceso_liberacion p ON p.id_proceso = o.id_proceso
       JOIN usuario u ON u.id_usuario = p.id_usuario_propietario
       WHERE o.id_objecion = $1 AND o.estado = 'ABIERTA' AND p.fecha_fin IS NULL
       FOR UPDATE OF o, p`,
      [idObjecion]
    );
    datos = r.rows[0];
    if (!datos) {
      await cliente.query('ROLLBACK');
      return null;
    }

    if (decision === 'DESESTIMAR') {
      await cliente.query("UPDATE objecion SET estado = 'RESUELTA', fecha_resolucion = NOW() WHERE id_objecion = $1", [idObjecion]);
      await cliente.query(
        `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
         VALUES ($1, 'RESOLVER_OBJECION_ADMIN', 'objecion', $2, $3, $4)`,
        [idAdmin, idObjecion, `Desestimada por el administrador: ${nota}`.slice(0, 300), ip]
      );
      if (datos.id_beneficiario) {
        const b = await cliente.query('SELECT id_beneficiario, nombres, correo FROM beneficiario WHERE id_beneficiario = $1', [datos.id_beneficiario]);
        avisar = b.rows;
      }
    } else {
      // Todas las objeciones abiertas del proceso quedan resueltas con la misma nota
      const cerradas = await cliente.query(
        "UPDATE objecion SET estado = 'RESUELTA', fecha_resolucion = NOW() WHERE id_proceso = $1 AND estado = 'ABIERTA' RETURNING id_objecion",
        [datos.id_proceso]
      );
      for (const c of cerradas.rows) {
        await cliente.query(
          `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
           VALUES ($1, 'RESOLVER_OBJECION_ADMIN', 'objecion', $2, $3, $4)`,
          [idAdmin, c.id_objecion, `Aceptada: el administrador canceló el proceso. ${nota}`.slice(0, 300), ip]
        );
      }
      await cliente.query("UPDATE proceso_liberacion SET estado = 'CANCELADO', fecha_fin = NOW() WHERE id_proceso = $1", [datos.id_proceso]);
      await cliente.query(
        `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
         VALUES ($1, 'CANCELAR_PROCESO_ADMIN', 'proceso_liberacion', $2, $3, $4)`,
        [idAdmin, datos.id_proceso, `El administrador canceló el proceso por una objeción. ${nota}`.slice(0, 300), ip]
      );
      // Se avisa a todos los herederos del proceso
      const b = await cliente.query(
        `SELECT DISTINCT b.id_beneficiario, b.nombres, b.correo FROM confirmacion_beneficiario c
         JOIN beneficiario b ON b.id_beneficiario = c.id_beneficiario WHERE c.id_proceso = $1`,
        [datos.id_proceso]
      );
      avisar = b.rows;
    }
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }

  // Los avisos van fuera de la transacción: si el correo falla, la decisión ya quedó guardada
  const cancelado = decision === 'CANCELAR_PROCESO';
  for (const h of avisar) {
    await notificar(
      { idBeneficiario: h.id_beneficiario, correo: h.correo },
      datos.id_proceso,
      cancelado ? 'LegadoSeguro: el proceso de liberación fue cancelado' : 'LegadoSeguro: se revisó tu objeción',
      cancelado
        ? `Hola ${h.nombres}, el administrador revisó la objeción presentada en el proceso de liberación del legado de ${datos.titular} y lo canceló.\n\nMotivo: ${nota}`
        : `Hola ${h.nombres}, el administrador revisó tu objeción en el proceso de liberación del legado de ${datos.titular} y la desestimó, así que el proceso continúa. Si estás de acuerdo, puedes volver a confirmar tu participación desde el portal.\n\nMotivo: ${nota}`
    );
  }
  return cancelado ? 'Objeción aceptada: el proceso quedó cancelado y se avisó a los herederos' : 'Objeción desestimada: el proceso continúa y se avisó al heredero';
}

// Solo para pruebas y la demostración: adelanta la membresía de pago de un usuario una etapa por pulsación,
// para mostrar sin esperar un mes los avisos y el paso al plan Básico (lo hace el monitoreo, como siempre):
//   vigente → faltan 2 días (aviso "vence pronto") → venció hace un momento (gracia) → terminó la gracia
export async function adelantarMembresia(idUsuario: number, idAdmin: number, ip: string | null): Promise<string | null> {
  const r = await pool.query(
    `SELECT s.id_suscripcion, s.fecha_fin, s.renovacion_cancelada, pl.nombre
     FROM suscripcion s JOIN plan pl ON pl.id_plan = s.id_plan
     WHERE s.id_usuario = $1 AND s.estado = 'ACTIVA' AND pl.precio > 0 AND s.fecha_fin IS NOT NULL
     ORDER BY s.fecha_inicio DESC LIMIT 1`,
    [idUsuario]
  );
  const s = r.rows[0];
  if (!s) return null;

  const faltan = (new Date(s.fecha_fin).getTime() - Date.now()) / 86400000;
  let sql: string, etapa: string;
  if (faltan > 2.5) {
    sql = "fecha_fin = NOW() + INTERVAL '2 days', aviso_por_vencer = NULL, aviso_vencida = NULL";
    etapa = 'ahora vence en 2 días';
  } else if (faltan > 0) {
    sql = "fecha_fin = NOW() - INTERVAL '1 minute', aviso_vencida = NULL";
    etapa = s.renovacion_cancelada ? 'terminó el mes de la membresía cancelada' : 'acaba de vencer (empieza la gracia)';
  } else {
    sql = "fecha_fin = NOW() - INTERVAL '7 days 1 minute'";
    etapa = 'terminaron los días de gracia';
  }
  await pool.query(`UPDATE suscripcion SET ${sql} WHERE id_suscripcion = $1`, [s.id_suscripcion]);
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'ADELANTAR_MEMBRESIA', 'suscripcion', $2, $3, $4)`,
    [idAdmin, s.id_suscripcion, `Prueba: el plan ${s.nombre} ${etapa}`, ip]
  );
  return `Plan ${s.nombre}: ${etapa}. Ejecuta el monitoreo para que envíe el aviso o pase al plan Básico`;
}
