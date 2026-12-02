// Evidencia de la membresía mensual (observación de la exposición del 01/12/2026).
// Crea un propietario temporal con el plan Premium y dos herederos, y recorre el mes: vigente, aviso de
// "vence pronto", vencida (gracia), fin de la gracia (pasa al Básico), cancelar, reanudar y cancelar en la gracia.
// No cobra con Niubiz ni usa números de boleta: la fecha de la renovación se prueba con su función pura.
// Borra todo al final.
// Uso (carpeta backend, sin enviar correos de verdad):  SMTP_HOST= npx tsx ../docs/herramientas/prueba-membresias.ts
import { pool } from '../../backend/src/config/database';
import {
  cancelarMembresia, estadoMembresia, finDelPeriodo, iniciarPago, limiteDeHerederos, obtenerSuscripcion,
  reanudarMembresia, revisarMembresias, sumarMes
} from '../../backend/src/services/suscripcion.service';

let fallas = 0;
const ok = (n: string, c: boolean, d = '') => { if (!c) fallas++; console.log(`${c ? 'OK   ' : 'FALLA'} ${n}${d ? ' | ' + d : ''}`); };
const D = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

async function main() {
  // 1. Funciones puras: estado del mes y fecha del nuevo vencimiento
  console.log('\n--- 1. Cálculos (sin base de datos) ---');
  const hoy = new Date('2026-12-02T12:00:00Z');
  ok('Faltan 20 días: VIGENTE, aún no renueva', (() => { const m = estadoMembresia(new Date(hoy.getTime() + 20 * D), false, hoy); return m.estado === 'VIGENTE' && !m.puedeRenovar; })());
  ok('Faltan 5 días: POR_VENCER, ya puede renovar', (() => { const m = estadoMembresia(new Date(hoy.getTime() + 5 * D), false, hoy); return m.estado === 'POR_VENCER' && m.puedeRenovar && m.diasRestantes === 5; })());
  ok('Venció ayer: EN_GRACIA, conserva el plan 7 días desde que venció', (() => { const v = new Date(hoy.getTime() - D); const m = estadoMembresia(v, false, hoy); return m.estado === 'EN_GRACIA' && m.puedeRenovar && iso(m.graciaHasta!) === iso(new Date(v.getTime() + 7 * D)); })());
  ok('Cancelada: CANCELADA, sin gracia', (() => { const m = estadoMembresia(new Date(hoy.getTime() + 10 * D), true, hoy); return m.estado === 'CANCELADA' && m.graciaHasta === null && !m.puedeRenovar; })());
  ok('Renovar 5 días antes: el mes nuevo empieza al terminar el pagado', iso(finDelPeriodo(new Date('2026-12-07T12:00:00Z'), hoy)) === '2027-01-07');
  ok('Renovar en la gracia (ya venció): empieza hoy', iso(finDelPeriodo(new Date('2026-11-30T12:00:00Z'), hoy)) === '2027-01-02');
  ok('Primer pago u otro plan: un mes desde hoy', iso(finDelPeriodo(null, hoy)) === '2027-01-02');
  ok('31 de enero + 1 mes = 28 de febrero', iso(sumarMes(new Date('2027-01-31T12:00:00Z'))) === '2027-02-28');

  let idUsuario: number | null = null;
  try {
    const rol = (await pool.query("SELECT id_rol FROM rol WHERE nombre = 'PROPIETARIO'")).rows[0].id_rol;
    idUsuario = (await pool.query(
      `INSERT INTO usuario (id_rol, nombres, apellidos, dni, correo, password_hash, estado)
       VALUES ($1, 'Marta', 'Membresía', '00000055', 'prueba.membresia@example.com', '$2a$10$hashDePrueba', 'ACTIVO') RETURNING id_usuario`, [rol])).rows[0].id_usuario;
    const premium = (await pool.query("SELECT id_plan, limite_herederos FROM plan WHERE nombre = 'Premium'")).rows[0];
    const basico = (await pool.query("SELECT limite_herederos FROM plan WHERE tipo = 'FREE'")).rows[0].limite_herederos;
    for (const [n, dni] of [['Pedro', '00000051'], ['Lucía', '00000052']]) {
      await pool.query(
        `INSERT INTO beneficiario (id_usuario_propietario, nombres, apellidos, dni, correo, parentesco, correo_verificado)
         VALUES ($1, $2, 'Membresía', $3, $4, 'Hijo/a', TRUE)`, [idUsuario, n, dni, `${n.toLowerCase().replace('í', 'i')}.membresia@example.com`]);
    }
    const nueva = async (dias: number) => (await pool.query(
      `INSERT INTO suscripcion (id_usuario, id_plan, estado, fecha_fin) VALUES ($1, $2, 'ACTIVA', NOW() + make_interval(days => $3)) RETURNING id_suscripcion`,
      [idUsuario, premium.id_plan, dias])).rows[0].id_suscripcion;
    const fila = async (id: number) => (await pool.query('SELECT * FROM suscripcion WHERE id_suscripcion = $1', [id])).rows[0];
    const mover = (id: number, sql: string) => pool.query(`UPDATE suscripcion SET fecha_fin = ${sql} WHERE id_suscripcion = $1`, [id]);

    // 2. Mes vigente
    console.log(`\n--- 2. Plan Premium (límite ${premium.limite_herederos}) pagado hace 10 días ---`);
    const s1 = await nueva(20);
    let sus: any = await obtenerSuscripcion(idUsuario!);
    ok('Suscripción vigente, aún no se puede renovar', sus.membresia?.estado === 'VIGENTE' && !sus.membresia.puedeRenovar, `vence ${iso(new Date(sus.membresia?.vence))}`);
    ok('Límite de herederos del Premium', (await limiteDeHerederos(idUsuario!)) === premium.limite_herederos);
    const pronto = await iniciarPago(premium.id_plan, idUsuario!, null).then(() => 'pasó', e => e.message as string);
    ok('Pagar el mismo plan con 20 días por delante se rechaza (o Niubiz no está configurado)', /podrás renovarlo|no está configurado/.test(pronto), pronto);

    // 3. Faltan 2 días: aviso
    console.log('\n--- 3. Faltan 2 días ---');
    await mover(s1, "NOW() + INTERVAL '2 days'");
    await revisarMembresias();
    let f = await fila(s1);
    ok('El monitoreo avisa "vence pronto"', !!f.aviso_por_vencer);
    const n1 = (await pool.query("SELECT asunto FROM notificacion WHERE id_usuario_destinatario = $1 AND asunto LIKE '%vence el%'", [idUsuario])).rows;
    ok('Llega el correo/notificación', n1.length === 1, n1[0]?.asunto);
    await revisarMembresias();
    const n2 = (await pool.query("SELECT COUNT(*)::int AS n FROM notificacion WHERE id_usuario_destinatario = $1 AND asunto LIKE '%vence el%'", [idUsuario])).rows[0].n;
    ok('No se repite en la siguiente pasada', n2 === 1);

    // 4. Venció: gracia
    console.log('\n--- 4. Venció hace un momento ---');
    await mover(s1, "NOW() - INTERVAL '1 minute'");
    await revisarMembresias();
    f = await fila(s1);
    sus = await obtenerSuscripcion(idUsuario!);
    ok('Aviso de vencida y empieza la gracia', !!f.aviso_vencida && f.estado === 'ACTIVA' && sus.membresia?.estado === 'EN_GRACIA', `conserva hasta ${iso(new Date(sus.membresia?.graciaHasta))}`);
    ok('Durante la gracia conserva el límite del Premium', (await limiteDeHerederos(idUsuario!)) === premium.limite_herederos);

    // 5. Terminó la gracia: plan Básico
    console.log('\n--- 5. Pasaron los 7 días de gracia sin renovar ---');
    await mover(s1, "NOW() - INTERVAL '7 days 1 minute'");
    await revisarMembresias();
    f = await fila(s1);
    ok('La suscripción queda VENCIDA', f.estado === 'VENCIDA');
    ok('Ahora rige el límite del plan Básico', (await limiteDeHerederos(idUsuario!)) === basico, `límite ${basico}`);
    const herederos = (await pool.query("SELECT COUNT(*)::int AS n FROM beneficiario WHERE id_usuario_propietario = $1 AND estado = 'ACTIVO'", [idUsuario])).rows[0].n;
    ok('Sus 2 herederos se conservan activos (no se borra nada)', herederos === 2);
    sus = await obtenerSuscripcion(idUsuario!);
    ok('Suscripción explica por qué está en Básico', sus.membresia === null && sus.terminada?.estado === 'VENCIDA', `${sus.terminada?.plan} venció`);
    const aud = (await pool.query("SELECT descripcion FROM auditoria WHERE accion = 'FIN_MEMBRESIA' AND id_entidad = $1", [s1])).rows[0];
    ok('Queda en la auditoría', !!aud, aud?.descripcion);

    // 6. Cancelar y reanudar
    console.log('\n--- 6. Nuevo mes pagado: cancelar y reanudar ---');
    const s2 = await nueva(20);
    const c1 = await cancelarMembresia(idUsuario!, '127.0.0.1');
    f = await fila(s2);
    ok('Cancelar: no corta nada en el acto', f.renovacion_cancelada && f.estado === 'ACTIVA' && (await limiteDeHerederos(idUsuario!)) === premium.limite_herederos, c1);
    ok('Cancelar otra vez se rechaza', await cancelarMembresia(idUsuario!, null).then(() => false, () => true));
    const r1 = await reanudarMembresia(idUsuario!, null);
    ok('Reanudar deshace la cancelación', !(await fila(s2)).renovacion_cancelada, r1);
    await cancelarMembresia(idUsuario!, null);
    await mover(s2, "NOW() - INTERVAL '1 minute'");
    await revisarMembresias();
    ok('Al terminar el mes pagado pasa al Básico sin gracia (CANCELADA)', (await fila(s2)).estado === 'CANCELADA' && (await limiteDeHerederos(idUsuario!)) === basico);
    const audC = (await pool.query("SELECT COUNT(*)::int AS n FROM auditoria WHERE accion IN ('CANCELAR_MEMBRESIA', 'REANUDAR_MEMBRESIA') AND id_entidad = $1", [s2])).rows[0].n;
    ok('Cancelar y reanudar quedan en la auditoría', audC === 3);

    // 7. Cancelar durante la gracia
    console.log('\n--- 7. Cancelar cuando ya estaba en la gracia ---');
    const s3 = await nueva(-2);
    const c3 = await cancelarMembresia(idUsuario!, null);
    ok('Pasa al Básico en el acto', (await fila(s3)).estado === 'CANCELADA' && (await limiteDeHerederos(idUsuario!)) === basico, c3);
  } finally {
    if (idUsuario) {
      const subs = (await pool.query('SELECT id_suscripcion FROM suscripcion WHERE id_usuario = $1', [idUsuario])).rows.map(r => r.id_suscripcion);
      await pool.query("DELETE FROM auditoria WHERE entidad = 'suscripcion' AND id_entidad = ANY($1)", [subs]);
      await pool.query('DELETE FROM notificacion WHERE id_usuario_destinatario = $1', [idUsuario]);
      await pool.query('DELETE FROM suscripcion WHERE id_usuario = $1', [idUsuario]);
      await pool.query('DELETE FROM beneficiario WHERE id_usuario_propietario = $1', [idUsuario]);
      await pool.query('DELETE FROM usuario WHERE id_usuario = $1', [idUsuario]);
    }
    const resto = (await pool.query("SELECT COUNT(*)::int AS n FROM usuario WHERE correo = 'prueba.membresia@example.com'")).rows[0].n;
    console.log(`\nLimpieza: ${resto === 0 ? 'no quedó nada de la prueba' : 'QUEDARON DATOS'}`);
    console.log(fallas === 0 ? 'RESULTADO: todo bien' : `RESULTADO: ${fallas} falla(s)`);
    await pool.end();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
