// Monitoreo de inactividad: el "paso 1" de la regla de liberación, en dos etapas.
//   1. ALERTA: cuando pasan los días de inactividad de la regla, se avisa al propietario por correo
//      y se le da un plazo de gracia para entrar.
//   2. PROCESO: si el plazo termina y no entró, recién ahí se abre el proceso y se avisa a los herederos.
// Si el propietario inicia sesión durante el plazo, la alerta queda resuelta y no pasa nada más.

import crypto from 'crypto';
import { pool } from '../config/database';
import { FRONTEND_URL } from '../config/env';
import { avisarInicioProceso, liberarProcesosListos } from './liberacion.service';
import { notificar } from './notificacion.service';
import { revisarMembresias } from './suscripcion.service';

type Inactivo = {
  id_regla: number; id_usuario: number; dias_inactividad: number; dias_gracia: number;
  nombres: string; correo: string; ultima_actividad: string;
};

export type ResumenMonitoreo = { revisados: number; alertas: number; iniciados: number; liberados: number; membresias: number };

export async function ejecutarMonitoreo(): Promise<ResumenMonitoreo> {
  // Quien volvió a entrar después de la alerta ya no está en riesgo
  await pool.query(
    `UPDATE alerta_inactividad al SET estado = 'RESUELTA'
     WHERE al.estado = 'ENVIADA'
       AND EXISTS (SELECT 1 FROM actividad_usuario a WHERE a.id_usuario = al.id_usuario AND a.fecha_actividad > al.fecha_alerta)`
  );

  const revisados = await pool.query(
    "SELECT COUNT(*)::int AS n FROM regla_liberacion r JOIN usuario u ON u.id_usuario = r.id_usuario WHERE r.estado = 'ACTIVA' AND u.estado = 'ACTIVO'"
  );

  let alertas = 0;
  let iniciados = 0;

  // Alertas vencidas sin respuesta: se abre el proceso. Lo que decide es que el propietario no volvió a
  // entrar dentro del plazo de gracia (si hubiera entrado, el paso anterior ya la habría resuelto), así que
  // no se vuelven a exigir los días de inactividad. Esto cubre también la alerta de "Simular inactividad".
  const vencidas = await pool.query<Inactivo & { id_alerta: number }>(
    `SELECT al.id_alerta, r.id_regla, r.id_usuario, r.dias_inactividad, r.dias_gracia, u.nombres, u.correo,
            NOW() AS ultima_actividad
     FROM alerta_inactividad al
     JOIN regla_liberacion r ON r.id_regla = al.id_regla
     JOIN usuario u ON u.id_usuario = al.id_usuario
     WHERE al.estado = 'ENVIADA' AND al.fecha_limite <= NOW()
       AND r.estado = 'ACTIVA' AND u.estado = 'ACTIVO'
       AND NOT EXISTS (
         SELECT 1 FROM proceso_liberacion p
         WHERE p.id_usuario_propietario = al.id_usuario AND p.fecha_fin IS NULL
       )`
  );
  for (const v of vencidas.rows) {
    await iniciarProceso(v);
    await pool.query("UPDATE alerta_inactividad SET estado = 'VENCIDA' WHERE id_alerta = $1", [v.id_alerta]);
    iniciados++;
  }

  // Los que ya tienen un proceso abierto (incluidos los recién abiertos) quedan fuera de esta búsqueda
  const inactivos = await buscarInactivosReal();

  for (const c of inactivos) {
    const pendiente = await pool.query(
      "SELECT id_alerta, fecha_limite <= NOW() AS vencida FROM alerta_inactividad WHERE id_usuario = $1 AND estado = 'ENVIADA' ORDER BY id_alerta DESC LIMIT 1",
      [c.id_usuario]
    );

    if (pendiente.rows.length === 0) {
      await enviarAlerta(c);
      alertas++;
    } else if (pendiente.rows[0].vencida) {
      await iniciarProceso(c);
      await pool.query("UPDATE alerta_inactividad SET estado = 'VENCIDA' WHERE id_alerta = $1", [pendiente.rows[0].id_alerta]);
      iniciados++;
    }
  }

  const liberados = await liberarProcesosListos();
  // Membresías: avisos de vencimiento y paso al plan Básico (no afecta a la liberación)
  const membresias = await revisarMembresias();
  return { revisados: revisados.rows[0].n, alertas, iniciados, liberados, membresias };
}

async function buscarInactivosReal(): Promise<Inactivo[]> {
  const r = await pool.query<Inactivo>(
    `SELECT r.id_regla, r.id_usuario, r.dias_inactividad, r.dias_gracia, u.nombres, u.correo,
            COALESCE((SELECT MAX(a.fecha_actividad) FROM actividad_usuario a WHERE a.id_usuario = r.id_usuario), u.fecha_registro) AS ultima_actividad
     FROM regla_liberacion r
     JOIN usuario u ON u.id_usuario = r.id_usuario
     WHERE r.estado = 'ACTIVA'
       AND u.estado = 'ACTIVO'
       AND NOT EXISTS (
         SELECT 1 FROM proceso_liberacion p
         WHERE p.id_usuario_propietario = r.id_usuario AND p.fecha_fin IS NULL
       )
       AND COALESCE(
             (SELECT MAX(a.fecha_actividad) FROM actividad_usuario a WHERE a.id_usuario = r.id_usuario),
             u.fecha_registro
           ) < NOW() - make_interval(days => r.dias_inactividad)`
  );
  return r.rows;
}

// Guarda la alerta y le avisa al propietario cuánto plazo tiene
async function enviarAlerta(c: Inactivo): Promise<void> {
  // M10: enlace de un solo uso para confirmar "sigo aquí" sin iniciar sesión; se guarda solo su huella
  const token = crypto.randomBytes(32).toString('hex');
  const alerta = await pool.query(
    `INSERT INTO alerta_inactividad (id_usuario, id_regla, fecha_limite, token_hash)
     VALUES ($1, $2, NOW() + make_interval(days => $3), $4) RETURNING fecha_limite`,
    [c.id_usuario, c.id_regla, c.dias_gracia, crypto.createHash('sha256').update(token).digest('hex')]
  );

  const dias = Math.floor((Date.now() - new Date(c.ultima_actividad).getTime()) / 86400000);
  const limite = new Date(alerta.rows[0].fecha_limite).toLocaleDateString('es-PE');

  await notificar(
    { idUsuario: c.id_usuario, correo: c.correo },
    null,
    'LegadoSeguro: ¿sigues ahí? Confirma que estás bien',
    `Hola ${c.nombres}, llevas ${dias} días sin entrar a LegadoSeguro y tu regla pide actuar a los ${c.dias_inactividad}. ` +
      `Tienes hasta el ${limite} (${c.dias_gracia} días) para iniciar sesión. Si no entras, avisaremos a tus herederos y comenzará el proceso de liberación.\n\n` +
      `Si estás bien, confírmalo con un clic (sin contraseña): ${FRONTEND_URL}/sigo-aqui?t=${token}\n` +
      'El enlace sirve una sola vez y vence con el plazo. No lo compartas.',
    `/sigo-aqui?t=${token}` // la notificación push abre directo "¿Sigues ahí?"
  );

  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
     VALUES ($1, 'ALERTA_INACTIVIDAD', 'usuario', $1, $2)`,
    [c.id_usuario, `Alerta por ${dias} días sin actividad; plazo hasta el ${limite}`]
  );
}

// Solo para la demostración: envía ya la alerta de inactividad (correo y notificación) como si el propietario
// llevara los días de su regla sin entrar. No cambia fechas en la base: solo crea la alerta, como el monitoreo.
// Después, "Adelantar plazo" y "Ejecutar monitoreo" muestran cómo se abre el proceso.
export async function simularInactividad(idUsuario: number): Promise<string | null> {
  const r = await pool.query<Inactivo>(
    `SELECT r.id_regla, r.id_usuario, r.dias_inactividad, r.dias_gracia, u.nombres, u.correo,
            NOW() - make_interval(days => r.dias_inactividad) AS ultima_actividad
     FROM regla_liberacion r JOIN usuario u ON u.id_usuario = r.id_usuario
     WHERE r.id_usuario = $1 AND r.estado = 'ACTIVA' AND u.estado = 'ACTIVO'`,
    [idUsuario]
  );
  if (r.rows.length === 0) return 'El usuario no tiene una regla de liberación activa';
  const abierto = await pool.query("SELECT 1 FROM proceso_liberacion WHERE id_usuario_propietario = $1 AND fecha_fin IS NULL AND estado <> 'CANCELADO'", [idUsuario]);
  if (abierto.rows.length > 0) return 'El usuario ya tiene un proceso de liberación en curso';
  const pendiente = await pool.query("SELECT 1 FROM alerta_inactividad WHERE id_usuario = $1 AND estado = 'ENVIADA'", [idUsuario]);
  if (pendiente.rows.length > 0) return 'El usuario ya tiene una alerta pendiente: usa "Adelantar plazo" o espera a que confirme';
  await enviarAlerta(r.rows[0]);
  return null;
}

async function iniciarProceso(c: Inactivo): Promise<void> {
  await crearProceso(
    c.id_usuario, c.id_regla, `Inactividad superior a ${c.dias_inactividad} días`,
    `El sistema detectó inactividad de más de ${c.dias_inactividad} días`
  );
}

// Abre un proceso de liberación con todos los activos vigentes del propietario y avisa a todos.
// Lo usan el monitoreo de inactividad y la aprobación de un reporte de fallecimiento (idReporte).
export async function crearProceso(idUsuario: number, idRegla: number, motivo: string, descripcion: string, idReporte: number | null = null): Promise<number> {
  let idProcesoCreado = 0;
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');

    const proceso = await cliente.query(
      `INSERT INTO proceso_liberacion (id_usuario_propietario, id_regla, estado, motivo, id_reporte_origen)
       VALUES ($1, $2, 'DETECTADO', $3, $4)
       RETURNING id_proceso`,
      [idUsuario, idRegla, motivo, idReporte]
    );
    const idProceso = proceso.rows[0].id_proceso;
    idProcesoCreado = idProceso;

    // Entran al proceso todos los activos vigentes del usuario
    await cliente.query(
      `INSERT INTO proceso_activo (id_proceso, id_activo, estado)
       SELECT $1, id_activo, 'PENDIENTE' FROM activo_digital WHERE id_usuario = $2 AND estado = 'ACTIVO'`,
      [idProceso, idUsuario]
    );

    // Cada beneficiario asignado a un activo debe confirmar por ese activo
    await cliente.query(
      `INSERT INTO confirmacion_beneficiario (id_proceso, id_activo, id_beneficiario)
       SELECT $1, ab.id_activo, ab.id_beneficiario
       FROM activo_beneficiario ab
       JOIN activo_digital a ON a.id_activo = ab.id_activo
       WHERE a.id_usuario = $2 AND a.estado = 'ACTIVO' AND ab.estado = 'ACTIVO'`,
      [idProceso, idUsuario]
    );

    await cliente.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
       VALUES ($1, 'INICIAR_PROCESO', 'proceso_liberacion', $2, $3)`,
      [idUsuario, idProceso, descripcion]
    );

    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }

  // Con el proceso ya guardado, se avisa al propietario y a los herederos
  await avisarInicioProceso(idProcesoCreado);
  return idProcesoCreado;
}
