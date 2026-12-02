// Planes y suscripción del usuario. Si no tiene ninguna suscripción vigente, está en el plan Básico (gratuito).
//
// Membresía mensual (migración 031): cada pago cubre un mes y fecha_fin es el día en que vence.
//   - 3 días antes y el día del vencimiento se avisa por correo y notificación (lo hace el monitoreo).
//   - Si no renueva, conserva el plan 7 días de gracia; después vuelve al Básico (estado VENCIDA).
//   - Volver al Básico no corta el acceso ni borra herederos: solo impide designar más de los que permite el plan.
//   - La falta de pago no detiene el monitoreo ni la liberación del legado.
//   - "Cancelar membresía" no corta nada en el acto: el plan sigue hasta el fin del mes pagado y luego pasa al Básico.

import { pool } from '../config/database';
import { API_PUBLIC_URL, FRONTEND_URL } from '../config/env';
import { autorizar, buscarCodigo, crearSesion, merchantId, modoPruebas, niubizActivo, urlScriptNiubiz } from './niubiz.service';
import { notificar } from './notificacion.service';

export const DIAS_GRACIA = 7;        // días que conserva el plan después de vencer, para renovar
export const DIAS_AVISO = 3;         // días antes del vencimiento en que se avisa
export const DIAS_PARA_RENOVAR = 7;  // desde cuántos días antes del vencimiento se puede renovar

// Suscripción vigente: activa y sin vencer. Las del plan Básico no vencen (fecha_fin vacía); una cancelada
// dura hasta fecha_fin; una que no se renovó conserva el plan durante la gracia.
export const SQL_VIGENTE = `s.estado = 'ACTIVA' AND (s.fecha_fin IS NULL
  OR (s.renovacion_cancelada AND s.fecha_fin > NOW())
  OR (NOT s.renovacion_cancelada AND s.fecha_fin + make_interval(days => ${DIAS_GRACIA}) > NOW()))`;

// Cuántos herederos permite el plan vigente del usuario (null = sin límite)
export async function limiteDeHerederos(idUsuario: number): Promise<number | null> {
  const plan = await pool.query(
    `SELECT p.limite_herederos AS limite
     FROM suscripcion s JOIN plan p ON p.id_plan = s.id_plan
     WHERE s.id_usuario = $1 AND ${SQL_VIGENTE}
     ORDER BY s.fecha_inicio DESC LIMIT 1`,
    [idUsuario]
  );
  if (plan.rows.length > 0) return plan.rows[0].limite;

  // Sin suscripción registrada = plan gratuito
  const gratuito = await pool.query("SELECT limite_herederos AS limite FROM plan WHERE tipo = 'FREE' AND estado = 'ACTIVO' LIMIT 1");
  return gratuito.rows[0]?.limite ?? null;
}

// Planes disponibles (los ve cualquiera, también en la página de inicio)
export async function listarPlanes() {
  const planes = await pool.query(
    `SELECT id_plan AS id, nombre, tipo, precio::float8 AS precio, descripcion,
            limite_herederos AS "limiteHerederos"
     FROM plan WHERE estado = 'ACTIVO' ORDER BY precio`
  );
  return planes.rows;
}

export async function obtenerSuscripcion(idUsuario: number) {
  const planes = await listarPlanes();

  const actual = await pool.query(
    `SELECT s.id_suscripcion AS id, s.id_plan AS "idPlan", s.fecha_inicio AS desde, s.fecha_fin AS vence,
            s.renovacion_cancelada AS cancelada
     FROM suscripcion s
     WHERE s.id_usuario = $1 AND ${SQL_VIGENTE}
     ORDER BY s.fecha_inicio DESC LIMIT 1`,
    [idUsuario]
  );

  // Sin suscripción vigente = plan gratuito
  const gratuito = planes.find(p => p.tipo === 'FREE');
  const a = actual.rows[0];
  const idPlanActual = a?.idPlan ?? gratuito?.id ?? null;
  const membresia = a?.vence ? estadoMembresia(new Date(a.vence), a.cancelada) : null;

  // Si su último plan de pago terminó hace poco (no renovó o lo canceló), se le explica por qué está en Básico
  const terminada = a ? null : (await pool.query(
    `SELECT pl.nombre AS plan, s.fecha_fin AS vencio, s.estado
     FROM suscripcion s JOIN plan pl ON pl.id_plan = s.id_plan
     WHERE s.id_usuario = $1 AND pl.precio > 0 AND s.fecha_fin > NOW() - INTERVAL '60 days'
       AND (s.estado = 'VENCIDA' OR (s.estado = 'CANCELADA' AND s.renovacion_cancelada))
     ORDER BY s.fecha_fin DESC LIMIT 1`,
    [idUsuario]
  )).rows[0] ?? null;

  const uso = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM activo_digital WHERE id_usuario = $1 AND estado = 'ACTIVO') AS activos,
       (SELECT COUNT(*)::int FROM beneficiario WHERE id_usuario_propietario = $1 AND estado = 'ACTIVO') AS beneficiarios`,
    [idUsuario]
  );

  const pagos = await pool.query(
    `SELECT p.fecha_pago AS fecha, p.monto::float8 AS monto, p.estado, pl.nombre AS plan, p.numero_pedido AS "numeroPedido",
            CASE WHEN p.serie IS NULL THEN NULL ELSE p.serie || '-' || LPAD(p.numero_comprobante::text, 8, '0') END AS comprobante
     FROM pago p
     JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
     JOIN plan pl ON pl.id_plan = s.id_plan
     WHERE s.id_usuario = $1 AND p.estado NOT IN ('PENDIENTE', 'PROCESANDO')
     ORDER BY p.fecha_pago DESC`,
    [idUsuario]
  );

  return {
    idPlanActual,
    desde: a?.desde ?? null,
    membresia,
    terminada,
    limiteHerederos: await limiteDeHerederos(idUsuario),
    planes,
    uso: uso.rows[0],
    pagos: pagos.rows
  };
}

const DIA = 24 * 60 * 60 * 1000;

// En qué momento de su mes está una membresía de pago (función pura: se prueba sin base de datos)
//   VIGENTE: faltan más de 7 días · POR_VENCER: 7 días o menos (ya puede renovar)
//   EN_GRACIA: venció hace menos de 7 días y conserva el plan · CANCELADA: el usuario la canceló; dura hasta que vence
export function estadoMembresia(vence: Date, cancelada: boolean, ahora = new Date()) {
  const diasRestantes = Math.ceil((vence.getTime() - ahora.getTime()) / DIA);
  const graciaHasta = new Date(vence.getTime() + DIAS_GRACIA * DIA);
  let estado: 'VIGENTE' | 'POR_VENCER' | 'EN_GRACIA' | 'CANCELADA';
  if (cancelada) estado = 'CANCELADA';
  else if (vence <= ahora) estado = 'EN_GRACIA';
  else if (diasRestantes <= DIAS_PARA_RENOVAR) estado = 'POR_VENCER';
  else estado = 'VIGENTE';
  return {
    estado,
    vence,
    diasRestantes: Math.max(diasRestantes, 0),
    graciaHasta: cancelada ? null : graciaHasta,
    puedeRenovar: estado === 'POR_VENCER' || estado === 'EN_GRACIA'
  };
}

// Suma un mes calendario; si el día no existe en el mes siguiente, queda en su último día (31/01 → 28/02)
export function sumarMes(d: Date): Date {
  const r = new Date(d);
  const dia = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + 1);
  const ultimo = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(dia, ultimo));
  return r;
}

// Fin del mes que se acaba de pagar. Al renovar antes de vencer (o en la gracia) el mes nuevo empieza cuando
// termina el pagado, así no se pierden días; si ya venció, o es otro plan, empieza hoy.
export function finDelPeriodo(finAnterior: Date | null, ahora = new Date()): Date {
  const base = finAnterior && finAnterior > ahora ? finAnterior : ahora;
  return sumarMes(base);
}

// Suscripción de pago vigente del usuario (o null si está en el Básico)
async function membresiaVigente(idUsuario: number) {
  const r = await pool.query(
    `SELECT s.id_suscripcion, s.id_plan, s.fecha_fin, s.renovacion_cancelada, pl.nombre
     FROM suscripcion s JOIN plan pl ON pl.id_plan = s.id_plan
     WHERE s.id_usuario = $1 AND pl.precio > 0 AND ${SQL_VIGENTE}
     ORDER BY s.fecha_inicio DESC LIMIT 1`,
    [idUsuario]
  );
  return r.rows[0] ?? null;
}

const fecha = (d: Date) => new Date(d).toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' });

// Cancelar la membresía: no se renueva. El plan sigue hasta el fin del mes pagado y después pasa al Básico.
// Si ya estaba en la gracia (el mes pagado terminó), pasa al Básico en el acto.
export async function cancelarMembresia(idUsuario: number, ip: string | null): Promise<string> {
  const m = await membresiaVigente(idUsuario);
  if (!m) throw new ReglaPago('No tienes un plan de pago que cancelar', 409);
  if (m.renovacion_cancelada) throw new ReglaPago('Tu membresía ya está cancelada', 409);

  const enGracia = new Date(m.fecha_fin) <= new Date();
  await pool.query(
    `UPDATE suscripcion SET renovacion_cancelada = TRUE, fecha_cancelacion = NOW()${enGracia ? ", estado = 'CANCELADA'" : ''}
     WHERE id_suscripcion = $1`,
    [m.id_suscripcion]
  );
  const mensaje = enGracia
    ? `Membresía cancelada: tu mes pagado ya había terminado, así que desde hoy tienes el plan Básico`
    : `Membresía cancelada: conservas el plan ${m.nombre} hasta el ${fecha(m.fecha_fin)}; después pasarás al plan Básico`;
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'CANCELAR_MEMBRESIA', 'suscripcion', $2, $3, $4)`,
    [idUsuario, m.id_suscripcion, mensaje.slice(0, 300), ip]
  );

  const u = (await pool.query('SELECT nombres, correo FROM usuario WHERE id_usuario = $1', [idUsuario])).rows[0];
  await notificar(
    { idUsuario, correo: u.correo }, null,
    'LegadoSeguro: cancelaste tu membresía',
    `Hola ${u.nombres}, ${mensaje.charAt(0).toLowerCase()}${mensaje.slice(1)}.\n\n` +
      'No perderás nada de lo registrado: tus activos y tus herederos se conservan, tu cuenta sigue activa y el monitoreo ' +
      'de inactividad y la liberación de tu legado siguen funcionando igual. Con el plan Básico solo no podrás designar ' +
      'más herederos de los que permite. Si cambias de opinión antes de esa fecha, puedes reanudarla desde Suscripción.',
    '/suscripcion'
  );
  return mensaje;
}

// Deshace la cancelación mientras el mes pagado no haya terminado
export async function reanudarMembresia(idUsuario: number, ip: string | null): Promise<string> {
  const m = await membresiaVigente(idUsuario);
  if (!m || !m.renovacion_cancelada) throw new ReglaPago('No tienes una membresía cancelada que reanudar', 409);
  await pool.query('UPDATE suscripcion SET renovacion_cancelada = FALSE, fecha_cancelacion = NULL WHERE id_suscripcion = $1', [m.id_suscripcion]);
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, 'REANUDAR_MEMBRESIA', 'suscripcion', $2, $3, $4)`,
    [idUsuario, m.id_suscripcion, `Reanudó la membresía ${m.nombre}`, ip]
  );
  const yaRenueva = estadoMembresia(new Date(m.fecha_fin), false).puedeRenovar;
  return `Membresía reanudada: tu plan ${m.nombre} vence el ${fecha(m.fecha_fin)}` +
    (yaRenueva ? ' y ya puedes renovarlo' : ` y podrás renovarlo desde ${DIAS_PARA_RENOVAR} días antes`);
}

// ---------- Monitoreo de las membresías (lo llama ejecutarMonitoreo) ----------

// Avisa antes y el día del vencimiento, pasa al Básico a quien no renovó tras la gracia y cierra las canceladas.
// Devuelve cuántas membresías cambiaron o recibieron aviso en esta pasada.
export async function revisarMembresias(): Promise<number> {
  let cambios = 0;
  const avisar = async (s: any, asunto: string, mensaje: string) =>
    notificar({ idUsuario: s.id_usuario, correo: s.correo }, null, asunto, mensaje, '/suscripcion');

  // 1. Faltan 3 días o menos: aviso para renovar (una sola vez)
  const porVencer = await pool.query(
    `SELECT s.id_suscripcion, s.id_usuario, s.fecha_fin, u.nombres, u.correo, pl.nombre AS plan
     FROM suscripcion s JOIN usuario u ON u.id_usuario = s.id_usuario JOIN plan pl ON pl.id_plan = s.id_plan
     WHERE s.estado = 'ACTIVA' AND NOT s.renovacion_cancelada AND s.aviso_por_vencer IS NULL AND pl.precio > 0
       AND s.fecha_fin > NOW() AND s.fecha_fin <= NOW() + make_interval(days => ${DIAS_AVISO})`
  );
  for (const s of porVencer.rows) {
    await avisar(s, `LegadoSeguro: tu plan ${s.plan} vence el ${fecha(s.fecha_fin)}`,
      `Hola ${s.nombres}, tu plan ${s.plan} vence el ${fecha(s.fecha_fin)}. Para seguir con él, renuévalo desde Suscripción.\n\n` +
      `Si no lo renuevas, lo conservarás ${DIAS_GRACIA} días más y después pasarás al plan Básico. Tus activos y herederos se conservan.`);
    await pool.query('UPDATE suscripcion SET aviso_por_vencer = NOW() WHERE id_suscripcion = $1', [s.id_suscripcion]);
    cambios++;
  }

  // 2. Venció sin renovar: empieza la gracia (aviso una sola vez)
  const vencidas = await pool.query(
    `SELECT s.id_suscripcion, s.id_usuario, s.fecha_fin, u.nombres, u.correo, pl.nombre AS plan
     FROM suscripcion s JOIN usuario u ON u.id_usuario = s.id_usuario JOIN plan pl ON pl.id_plan = s.id_plan
     WHERE s.estado = 'ACTIVA' AND NOT s.renovacion_cancelada AND s.aviso_vencida IS NULL AND pl.precio > 0
       AND s.fecha_fin <= NOW() AND s.fecha_fin + make_interval(days => ${DIAS_GRACIA}) > NOW()`
  );
  for (const s of vencidas.rows) {
    const hasta = new Date(new Date(s.fecha_fin).getTime() + DIAS_GRACIA * DIA);
    await avisar(s, `LegadoSeguro: tu plan ${s.plan} venció`,
      `Hola ${s.nombres}, tu plan ${s.plan} venció el ${fecha(s.fecha_fin)}. Lo conservas hasta el ${fecha(hasta)} para que lo renueves desde Suscripción; ` +
      'después pasarás al plan Básico. Tu cuenta, tus activos y tus herederos se conservan, y tu legado sigue protegido.');
    await pool.query('UPDATE suscripcion SET aviso_vencida = NOW() WHERE id_suscripcion = $1', [s.id_suscripcion]);
    cambios++;
  }

  // 3. Terminó la gracia (no renovó) o terminó el mes de una membresía cancelada: pasa al Básico
  const terminadas = await pool.query(
    `UPDATE suscripcion s SET estado = CASE WHEN s.renovacion_cancelada THEN 'CANCELADA' ELSE 'VENCIDA' END
     FROM plan pl
     WHERE pl.id_plan = s.id_plan AND s.estado = 'ACTIVA' AND pl.precio > 0 AND s.fecha_fin IS NOT NULL
       AND ((s.renovacion_cancelada AND s.fecha_fin <= NOW())
         OR (NOT s.renovacion_cancelada AND s.fecha_fin + make_interval(days => ${DIAS_GRACIA}) <= NOW()))
     RETURNING s.id_suscripcion, s.id_usuario, s.estado, pl.nombre AS plan`
  );
  for (const s of terminadas.rows) {
    const u = (await pool.query('SELECT nombres, correo FROM usuario WHERE id_usuario = $1', [s.id_usuario])).rows[0];
    const motivo = s.estado === 'CANCELADA' ? 'terminó el mes de la membresía que cancelaste' : `no se renovó y terminaron los ${DIAS_GRACIA} días de gracia`;
    await pool.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
       VALUES (NULL, 'FIN_MEMBRESIA', 'suscripcion', $1, $2)`,
      [s.id_suscripcion, `Plan ${s.plan} de ${u.nombres}: ${motivo}; pasa al plan Básico`.slice(0, 300)]
    );
    await avisar({ ...s, ...u }, 'LegadoSeguro: ahora tienes el plan Básico',
      `Hola ${u.nombres}, tu plan ${s.plan} terminó porque ${motivo}. Desde hoy tienes el plan Básico.\n\n` +
      'No perdiste nada: tu cuenta sigue activa, tus activos y todos tus herederos se conservan, y el monitoreo y la liberación ' +
      'de tu legado siguen funcionando igual. Solo no podrás designar más herederos de los que permite el plan Básico. ' +
      'Puedes volver a un plan de pago cuando quieras desde Suscripción.');
    cambios++;
  }
  return cambios;
}

// ---------- Cobro de un plan de pago con Niubiz ----------

// Versión de los términos y condiciones que se muestran antes de pagar (la misma que muestra el frontend)
export const VERSION_TERMINOS = '1.2';

// Errores de regla de negocio: el controlador los convierte en 400, 404, 409 o 502
export class ReglaPago extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

// Si Niubiz devuelve un código que no está en su tabla (anexo b), se usa este mensaje
const MENSAJE_DENEGADO = 'Operación denegada. Contacta con la entidad emisora de tu tarjeta.';

// Prepara el pago: crea la sesión en Niubiz y deja anotado un pago pendiente con su número de pedido.
// El monto sale siempre de la tabla plan, nunca del navegador.
export type DatosComprobante = { tipo: 'BOLETA' | 'FACTURA'; ruc?: string; razonSocial?: string };

// Valida lo que el usuario indica para su comprobante: boleta (con su DNI) o factura (con RUC y razón social)
export function validarComprobante(entrada: unknown): DatosComprobante {
  const c = (entrada ?? {}) as Record<string, unknown>;
  if (c.tipo !== 'FACTURA') return { tipo: 'BOLETA' };
  const ruc = String(c.ruc ?? '').trim();
  const razonSocial = String(c.razonSocial ?? '').trim().replace(/\s+/g, ' ');
  if (!/^(10|15|17|20)\d{9}$/.test(ruc)) throw new ReglaPago('El RUC debe tener 11 dígitos y empezar con 10 o 20', 400);
  if (razonSocial.length < 3 || razonSocial.length > 150) throw new ReglaPago('Escribe la razón social (entre 3 y 150 caracteres)', 400);
  return { tipo: 'FACTURA', ruc, razonSocial };
}

export async function iniciarPago(idPlan: number, idUsuario: number, ip: string | null, comprobante: DatosComprobante = { tipo: 'BOLETA' }) {
  if (!niubizActivo()) throw new ReglaPago('El pago con tarjeta todavía no está configurado', 409);

  const plan = await pool.query(
    "SELECT precio::float8 AS precio FROM plan WHERE id_plan = $1 AND estado = 'ACTIVO'",
    [idPlan]
  );
  if (plan.rows.length === 0) throw new ReglaPago('El plan no existe', 404);
  const monto: number = plan.rows[0].precio;
  if (monto <= 0) throw new ReglaPago('Este plan no requiere pago', 400);

  // El mismo plan se renueva desde 7 días antes de vencer o durante la gracia; antes, no hace falta pagar
  const actual = await membresiaVigente(idUsuario);
  if (actual && actual.id_plan === idPlan) {
    if (actual.renovacion_cancelada) throw new ReglaPago('Tu membresía está cancelada: primero pulsa "Reanudar membresía"', 409);
    const m = estadoMembresia(new Date(actual.fecha_fin), false);
    if (!m.puedeRenovar) {
      throw new ReglaPago(`Tu plan vence el ${fecha(actual.fecha_fin)}: podrás renovarlo desde ${DIAS_PARA_RENOVAR} días antes`, 409);
    }
  }

  let sessionKey: string;
  try {
    sessionKey = await crearSesion(monto, ip);
  } catch (error) {
    console.error('Niubiz: no se pudo crear la sesión de pago:', error);
    throw new ReglaPago('No se pudo iniciar el pago. Inténtalo más tarde', 502);
  }

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    // Un intento anterior que no terminó ya no sirve
    await cliente.query(
      `UPDATE pago SET estado = 'EXPIRADO'
       WHERE estado = 'PENDIENTE' AND id_suscripcion IN
         (SELECT id_suscripcion FROM suscripcion WHERE id_usuario = $1 AND estado = 'PENDIENTE')`,
      [idUsuario]
    );
    await cliente.query(
      "UPDATE suscripcion SET estado = 'CANCELADA', fecha_fin = NOW() WHERE id_usuario = $1 AND estado = 'PENDIENTE'",
      [idUsuario]
    );
    const suscripcion = await cliente.query(
      "INSERT INTO suscripcion (id_usuario, id_plan, estado) VALUES ($1, $2, 'PENDIENTE') RETURNING id_suscripcion",
      [idUsuario, idPlan]
    );
    const pago = await cliente.query(
      `INSERT INTO pago (id_suscripcion, monto, estado, numero_pedido, tipo_comprobante, ruc_cliente, razon_social)
       VALUES ($1, $2, 'PENDIENTE', nextval('seq_numero_pedido'), $3, $4, $5) RETURNING id_pago, numero_pedido`,
      [suscripcion.rows[0].id_suscripcion, monto, comprobante.tipo, comprobante.ruc ?? null, comprobante.razonSocial ?? null]
    );
    // Queda constancia de que aceptó los términos y condiciones antes de pagar, con su versión y su IP
    await cliente.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
       VALUES ($1, 'ACEPTAR_TERMINOS', 'pago', $2, $3, $4)`,
      [idUsuario, pago.rows[0].id_pago, `Aceptó los términos y condiciones (versión ${VERSION_TERMINOS}) antes de pagar el pedido ${pago.rows[0].numero_pedido}`, ip]
    );
    const usuario = await cliente.query('SELECT correo FROM usuario WHERE id_usuario = $1', [idUsuario]);
    await cliente.query('COMMIT');

    const numeroPedido: number = pago.rows[0].numero_pedido;
    return {
      sessionKey,
      merchantId,
      numeroPedido,
      monto,
      // En el ambiente de pruebas no se envía el correo: así el formulario lo pide y el tester elige el escenario
      correo: modoPruebas ? null : usuario.rows[0].correo as string,
      pruebas: modoPruebas,
      urlScript: urlScriptNiubiz,
      urlRespuesta: `${API_PUBLIC_URL}/api/pago/respuesta?pedido=${numeroPedido}`,
      urlVencido: `${FRONTEND_URL}/suscripcion`
    };
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

// Recibe el resultado del formulario de Niubiz: pide la autorización y, solo si fue aprobada (código 000) y por el
// monto esperado, activa el plan. Cada pedido se procesa una sola vez; si no se puede confirmar queda en REVISAR.
// Devuelve true solo si el pago quedó aprobado y el plan activado
export async function confirmarPago(numeroPedido: number, tokenTransaccion: string, ip: string | null): Promise<boolean> {
  // Toma el pedido: un reintento o un doble envío ya no lo encuentra pendiente y no cobra dos veces
  const tomado = await pool.query(
    `UPDATE pago SET estado = 'PROCESANDO'
     WHERE numero_pedido = $1 AND estado = 'PENDIENTE'
     RETURNING id_pago, id_suscripcion, monto::float8 AS monto`,
    [numeroPedido]
  );
  if (tomado.rows.length === 0) return false;
  const { id_pago: idPago, id_suscripcion: idSuscripcion, monto } = tomado.rows[0];

  const revisar = (motivo: string, resultado?: { codigoAccion: string; idTransaccion: string | null }) =>
    pool.query(
      "UPDATE pago SET estado = 'REVISAR', descripcion_accion = $2, codigo_accion = $3, id_transaccion = $4 WHERE id_pago = $1",
      [idPago, motivo, resultado?.codigoAccion ?? null, resultado?.idTransaccion ?? null]
    );

  let r;
  try {
    r = await autorizar(tokenTransaccion, numeroPedido, monto);
  } catch (error) {
    console.error(`Niubiz: no se pudo confirmar el pedido ${numeroPedido}:`, error);
    await revisar('No se pudo confirmar el resultado con Niubiz');
    return false;
  }

  if (!r.aprobado) {
    // Observado = frenado por el antifraude o por la autenticación; denegado = rechazado por el banco u otro motivo
    const estadoFinal = buscarCodigo(r.codigoAccion)?.observada ? 'OBSERVADO' : 'DENEGADO';
    await pool.query(
      `UPDATE pago SET estado = $5, codigo_accion = $2, descripcion_accion = $3, tarjeta_enmascarada = $4,
              marca = $6, id_transaccion = $7, fecha_transaccion = COALESCE($8, NOW())
       WHERE id_pago = $1`,
      [idPago, r.codigoAccion, r.descripcion.slice(0, 200), r.tarjeta, estadoFinal, r.marca, r.idTransaccion, r.fechaTransaccion]
    );
    await pool.query("UPDATE suscripcion SET estado = 'CANCELADA', fecha_fin = NOW() WHERE id_suscripcion = $1", [idSuscripcion]);
    return false;
  }

  if (r.montoAutorizado !== null && Math.abs(r.montoAutorizado - monto) > 0.001) {
    await revisar('El monto autorizado no coincide con el precio del plan', r);
    return false;
  }

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const datos = await cliente.query(
      `SELECT s.id_usuario, s.id_plan, p.nombre FROM suscripcion s JOIN plan p ON p.id_plan = s.id_plan
       WHERE s.id_suscripcion = $1`,
      [idSuscripcion]
    );
    const { id_usuario: idUsuario, id_plan: idPlan, nombre } = datos.rows[0];
    // Renovación del mismo plan: el nuevo mes empieza cuando termina el que ya pagó (no se pierden días).
    // Cambio a otro plan: empieza hoy y corre un mes.
    const previo = await cliente.query(
      `SELECT s.fecha_fin FROM suscripcion s WHERE s.id_usuario = $1 AND s.id_plan = $2 AND s.id_suscripcion <> $3
         AND s.fecha_fin IS NOT NULL AND ${SQL_VIGENTE}
       ORDER BY s.fecha_inicio DESC LIMIT 1`,
      [idUsuario, idPlan, idSuscripcion]
    );
    const renovacion = previo.rows.length > 0;
    await cliente.query(
      `UPDATE suscripcion SET estado = $3, fecha_fin = CASE WHEN fecha_fin IS NULL OR fecha_fin > NOW() THEN NOW() ELSE fecha_fin END
       WHERE id_usuario = $1 AND estado = 'ACTIVA' AND id_suscripcion <> $2`,
      [idUsuario, idSuscripcion, renovacion ? 'RENOVADA' : 'CANCELADA']
    );
    await cliente.query(
      "UPDATE suscripcion SET estado = 'ACTIVA', fecha_inicio = NOW(), fecha_fin = $2 WHERE id_suscripcion = $1",
      [idSuscripcion, finDelPeriodo(renovacion ? new Date(previo.rows[0].fecha_fin) : null)]
    );
    // Correlativo del comprobante sin saltos: se toma dentro de esta misma transacción; si se revierte, el número no se pierde
    const tipo = await cliente.query('SELECT tipo_comprobante FROM pago WHERE id_pago = $1', [idPago]);
    const serie = tipo.rows[0].tipo_comprobante === 'FACTURA' ? 'F001' : 'B001';
    const correlativo = await cliente.query('UPDATE comprobante_serie SET ultimo = ultimo + 1 WHERE serie = $1 RETURNING ultimo', [serie]);
    await cliente.query(
      `UPDATE pago SET estado = 'COMPLETADO', fecha_pago = NOW(), id_transaccion = $2, tarjeta_enmascarada = $3,
              codigo_accion = $4, descripcion_accion = $5, referencia_pago_externa = $2,
              codigo_autorizacion = $6, eci = $7, marca = $8, fecha_transaccion = COALESCE($9, NOW()),
              serie = $10, numero_comprobante = $11
       WHERE id_pago = $1`,
      [idPago, r.idTransaccion, r.tarjeta, r.codigoAccion, r.descripcion.slice(0, 200), r.codigoAutorizacion, r.eci, r.marca, r.fechaTransaccion, serie, correlativo.rows[0].ultimo]
    );
    await cliente.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
       VALUES ($1, 'PAGO_PLAN', 'pago', $2, $3, $4)`,
      [idUsuario, idPago, `Pago del plan ${nombre} (pedido ${numeroPedido})`, ip]
    );
    await cliente.query('COMMIT');
    return true;
  } catch (error) {
    // Niubiz ya cobró pero no se pudo activar el plan: queda marcado para revisarlo a mano
    await cliente.query('ROLLBACK');
    console.error(`Pedido ${numeroPedido} cobrado en Niubiz pero no activado:`, error);
    await revisar('Cobrado en Niubiz pero no se activó el plan', r);
    return false;
  } finally {
    cliente.release();
  }
}

// Todo lo que se sabe de un pago del usuario (sirve para el detalle en pantalla y para el comprobante)
// idUsuario = null: cualquier usuario (solo lo usa el administrador)
export async function datosDelPago(numeroPedido: number, idUsuario: number | null) {
  const r = await pool.query(
    `SELECT p.estado, p.codigo_accion AS codigo, p.descripcion_accion AS "descripcionNiubiz", p.monto::float8 AS monto,
            p.fecha_pago AS fecha, p.fecha_transaccion AS "fechaTransaccion", p.tarjeta_enmascarada AS tarjeta, p.marca,
            p.codigo_autorizacion AS "codigoAutorizacion", p.eci, p.id_transaccion AS "idTransaccion",
            p.tipo_comprobante AS "tipoComprobante", p.serie, p.numero_comprobante AS "numeroComprobante",
            p.ruc_cliente AS ruc, p.razon_social AS "razonSocial",
            pl.nombre AS plan, u.nombres, u.apellidos, u.dni, u.correo
     FROM pago p
     JOIN suscripcion s ON s.id_suscripcion = p.id_suscripcion
     JOIN plan pl ON pl.id_plan = s.id_plan
     JOIN usuario u ON u.id_usuario = s.id_usuario
     WHERE p.numero_pedido = $1 AND ($2::int IS NULL OR s.id_usuario = $2)`,
    [numeroPedido, idUsuario]
  );
  if (r.rows.length === 0) throw new ReglaPago('No encontramos ese pago', 404);
  return r.rows[0];
}

// Resultado de un pago para mostrárselo a su dueño al volver de Niubiz
export async function verPago(numeroPedido: number, idUsuario: number) {
  const d = await datosDelPago(numeroPedido, idUsuario);
  const { estado, codigo, plan } = d;
  const mensajes: Record<string, string> = {
    COMPLETADO: `Pago aprobado. Ya tienes el plan ${plan}.`,
    DENEGADO: buscarCodigo(codigo)?.mensajeCliente ?? MENSAJE_DENEGADO,
    OBSERVADO: `Tu pago fue observado por el sistema de seguridad y no se cobró. Comunícate con soporte indicando el pedido ${numeroPedido}.`,
    PENDIENTE: 'No se completó el pago. Puedes intentarlo de nuevo.',
    PROCESANDO: 'Tu pago se está procesando. Actualiza esta página en unos segundos.',
    EXPIRADO: 'Este intento de pago venció. Puedes intentarlo de nuevo.',
    REVISAR: `No pudimos confirmar tu pago. Si te cobraron, comunícate con nosotros indicando el pedido ${numeroPedido}.`
  };
  const info = buscarCodigo(codigo);
  return {
    estado: estado as string,
    numeroPedido,
    mensaje: mensajes[estado] ?? mensajes['REVISAR'],
    plan: plan as string,
    monto: d.monto as number,
    // Lo que se registró en Niubiz: código y texto de la respuesta, para soporte y para el comprobante
    respuestaNiubiz: codigo ? { codigo: codigo as string, descripcion: (info?.apoyoComercio ?? d.descripcionNiubiz ?? '') as string, categoria: (info?.categoria ?? null) as string | null } : null,
    fecha: (d.fechaTransaccion ?? d.fecha) as Date,
    tarjeta: d.tarjeta as string | null,
    marca: d.marca as string | null,
    codigoAutorizacion: d.codigoAutorizacion as string | null,
    comprobante: d.serie ? { tipo: d.tipoComprobante as string, numero: `${d.serie}-${String(d.numeroComprobante).padStart(8, '0')}` } : null
  };
}
