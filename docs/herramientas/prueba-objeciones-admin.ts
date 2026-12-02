// Evidencia: el administrador resuelve las objeciones cuando el titular no puede (falleció o no responde).
// Crea un titular temporal con dos herederas y un proceso, presenta objeciones y prueba las dos decisiones:
// desestimar (el proceso sigue y la heredera puede volver a confirmar) y cancelar el proceso.
// Revisa la auditoría y los avisos, y borra todo al final.
// Uso (carpeta backend, sin enviar correos de verdad):  SMTP_HOST= npx tsx ../docs/herramientas/prueba-objeciones-admin.ts
import { pool } from '../../backend/src/config/database';
import { listarObjeciones, resolverObjecionAdmin } from '../../backend/src/services/admin.service';

let fallas = 0;
const ok = (n: string, c: boolean, d = '') => { if (!c) fallas++; console.log(`${c ? 'OK   ' : 'FALLA'} ${n}${d ? ' | ' + d : ''}`); };

// Misma condición que usa el monitoreo (liberarProcesosListos) para liberar, pero solo para el proceso de la prueba:
// así la prueba no libera procesos reales de la base.
const listoParaLiberar = async (id: number) => (await pool.query(
  `SELECT 1 FROM proceso_liberacion p JOIN regla_liberacion r ON r.id_regla = p.id_regla
   WHERE p.id_proceso = $1 AND p.estado = 'EN_ESPERA' AND p.fecha_fin IS NULL
     AND p.fecha_espera + make_interval(days => r.dias_periodo_espera) <= NOW()
     AND NOT EXISTS (SELECT 1 FROM objecion o WHERE o.id_proceso = p.id_proceso AND o.estado = 'ABIERTA')`, [id])).rows.length > 0;

async function main() {
  let idUsuario: number | null = null;
  let idAdmin: number;
  const procesos: number[] = [];
  const objeciones: number[] = [];
  try {
    idAdmin = (await pool.query("SELECT u.id_usuario FROM usuario u JOIN rol r ON r.id_rol = u.id_rol WHERE r.nombre = 'ADMINISTRADOR' LIMIT 1")).rows[0].id_usuario;
    const rol = (await pool.query("SELECT id_rol FROM rol WHERE nombre = 'PROPIETARIO'")).rows[0].id_rol;
    idUsuario = (await pool.query(
      `INSERT INTO usuario (id_rol, nombres, apellidos, dni, correo, password_hash, estado)
       VALUES ($1, 'Titular', 'Objeciones', '00000077', 'titular.objeciones@example.com', '$2a$10$hashDePrueba', 'ACTIVO') RETURNING id_usuario`, [rol])).rows[0].id_usuario;
    const tipo = (await pool.query('SELECT id_tipo FROM tipo_activo ORDER BY id_tipo LIMIT 1')).rows[0].id_tipo;
    const idActivo = (await pool.query(
      `INSERT INTO activo_digital (id_usuario, id_tipo, nombre, estado) VALUES ($1, $2, 'Cuenta de prueba', 'ACTIVO') RETURNING id_activo`,
      [idUsuario, tipo])).rows[0].id_activo;
    const idRegla = (await pool.query(
      `INSERT INTO regla_liberacion (id_usuario, dias_inactividad, dias_periodo_espera, min_confirmaciones, estado)
       VALUES ($1, 30, 7, 1, 'ACTIVA') RETURNING id_regla`, [idUsuario])).rows[0].id_regla;
    const h1 = (await pool.query(
      `INSERT INTO beneficiario (id_usuario_propietario, nombres, apellidos, dni, correo, parentesco, correo_verificado)
       VALUES ($1, 'Ana', 'Prueba', '00000071', 'ana.objeciones@example.com', 'Hija', TRUE) RETURNING id_beneficiario`, [idUsuario])).rows[0].id_beneficiario;
    const h2 = (await pool.query(
      `INSERT INTO beneficiario (id_usuario_propietario, nombres, apellidos, dni, correo, parentesco, correo_verificado)
       VALUES ($1, 'Luis', 'Prueba', '00000072', 'luis.objeciones@example.com', 'Hijo', TRUE) RETURNING id_beneficiario`, [idUsuario])).rows[0].id_beneficiario;

    // Un proceso en la espera final, ya vencida, con una objeción abierta de Ana (Luis confirmó)
    const nuevoProceso = async () => {
      const id = (await pool.query(
        `INSERT INTO proceso_liberacion (id_usuario_propietario, id_regla, estado, fecha_espera)
         VALUES ($1, $2, 'EN_ESPERA', NOW() - INTERVAL '8 days') RETURNING id_proceso`, [idUsuario, idRegla])).rows[0].id_proceso;
      procesos.push(id);
      await pool.query(
        `INSERT INTO confirmacion_beneficiario (id_proceso, id_activo, id_beneficiario, resultado, fecha)
         VALUES ($1, $2, $3, 'OBJETADA', NOW()), ($1, $2, $4, 'CONFIRMADA', NOW())`, [id, idActivo, h1, h2]);
      const o = (await pool.query(
        `INSERT INTO objecion (id_proceso, id_beneficiario, motivo, estado) VALUES ($1, $2, 'Creo que mi padre sigue vivo, solo está de viaje', 'ABIERTA')
         RETURNING id_objecion`, [id, h1])).rows[0].id_objecion;
      objeciones.push(o);
      return { id, o };
    };

    // El titular falleció: no hay quien resuelva la objeción y el proceso queda bloqueado
    const a = await nuevoProceso();
    console.log(`\n--- 1. Proceso N.° ${a.id} con la objeción N.° ${a.o} abierta y la espera ya vencida ---`);
    ok('Con la objeción abierta, el monitoreo NO libera el legado', !(await listoParaLiberar(a.id)));

    const lista = await listarObjeciones();
    const fila = lista.find((x: any) => x.id === a.o);
    ok('El administrador la ve en su lista, primero las abiertas', !!fila && lista[0].estado === 'ABIERTA',
      fila ? `autor=${fila.autor} | titular=${fila.titular} | estado=${fila.estado}` : 'no aparece');

    // 2. Desestimar
    console.log('\n--- 2. El administrador la desestima ---');
    const r1 = await resolverObjecionAdmin(a.o, 'DESESTIMAR', 'El fallecimiento está acreditado con el acta; la objeción no tiene sustento.', idAdmin, '127.0.0.1');
    ok('Responde que el proceso continúa', !!r1 && r1.includes('desestimada'), r1 ?? 'null');
    const ob = (await pool.query('SELECT estado, fecha_resolucion FROM objecion WHERE id_objecion = $1', [a.o])).rows[0];
    ok('La objeción queda RESUELTA con fecha', ob.estado === 'RESUELTA' && !!ob.fecha_resolucion);
    const aud1 = (await pool.query("SELECT id_usuario, descripcion, ip_origen FROM auditoria WHERE accion = 'RESOLVER_OBJECION_ADMIN' AND id_entidad = $1", [a.o])).rows[0];
    ok('Queda en la auditoría con el admin, la nota y la IP', aud1?.id_usuario === idAdmin && aud1?.ip_origen === '127.0.0.1', aud1?.descripcion);
    const av1 = (await pool.query('SELECT asunto FROM notificacion WHERE id_proceso = $1 AND id_beneficiario_destinatario = $2', [a.id, h1])).rows;
    ok('Se avisa a la heredera que objetó', av1.length === 1, av1[0]?.asunto);
    const otra = await resolverObjecionAdmin(a.o, 'DESESTIMAR', 'Segundo intento sobre la misma objeción', idAdmin, null);
    ok('No se puede resolver dos veces', otra === null);
    ok('Sin objeciones abiertas, el monitoreo ya lo libera en su próxima pasada', await listoParaLiberar(a.id));

    // 3. Cancelar el proceso
    const b = await nuevoProceso();
    console.log(`\n--- 3. Proceso N.° ${b.id}: el administrador le da la razón a la heredera y cancela ---`);
    const r2 = await resolverObjecionAdmin(b.o, 'CANCELAR_PROCESO', 'El titular se comunicó con soporte: está vivo. Se cancela el proceso.', idAdmin, '127.0.0.1');
    ok('Responde que el proceso quedó cancelado', !!r2 && r2.includes('cancelado'), r2 ?? 'null');
    const p = (await pool.query('SELECT estado, fecha_fin FROM proceso_liberacion WHERE id_proceso = $1', [b.id])).rows[0];
    ok('El proceso queda CANCELADO y cerrado', p.estado === 'CANCELADO' && !!p.fecha_fin, `estado=${p.estado}`);
    const aud2 = (await pool.query("SELECT descripcion FROM auditoria WHERE accion = 'CANCELAR_PROCESO_ADMIN' AND id_entidad = $1", [b.id])).rows[0];
    ok('La cancelación queda en la auditoría', !!aud2, aud2?.descripcion);
    const av2 = (await pool.query('SELECT DISTINCT id_beneficiario_destinatario FROM notificacion WHERE id_proceso = $1', [b.id])).rows;
    ok('Se avisa a los dos herederos del proceso', av2.length === 2);
    const tarde = await resolverObjecionAdmin(b.o, 'DESESTIMAR', 'Intento sobre un proceso ya cancelado', idAdmin, null);
    ok('Con el proceso terminado ya no se puede decidir', tarde === null);
  } finally {
    // Limpieza: todo lo creado por la prueba
    if (procesos.length) {
      await pool.query("DELETE FROM auditoria WHERE (entidad = 'objecion' AND id_entidad = ANY($1)) OR (entidad = 'proceso_liberacion' AND id_entidad = ANY($2))", [objeciones, procesos]);
      for (const t of ['notificacion', 'entrega', 'objecion', 'confirmacion_beneficiario', 'verificacion_beneficiario']) {
        await pool.query(`DELETE FROM ${t} WHERE id_proceso = ANY($1)`, [procesos]);
      }
      await pool.query('DELETE FROM proceso_liberacion WHERE id_proceso = ANY($1)', [procesos]);
    }
    if (idUsuario) {
      await pool.query('DELETE FROM beneficiario WHERE id_usuario_propietario = $1', [idUsuario]);
      await pool.query('DELETE FROM regla_liberacion WHERE id_usuario = $1', [idUsuario]);
      await pool.query('DELETE FROM activo_digital WHERE id_usuario = $1', [idUsuario]);
      await pool.query('DELETE FROM usuario WHERE id_usuario = $1', [idUsuario]);
    }
    const resto = (await pool.query("SELECT COUNT(*)::int AS n FROM usuario WHERE correo = 'titular.objeciones@example.com'")).rows[0].n;
    console.log(`\nLimpieza: ${resto === 0 ? 'no quedó nada de la prueba' : 'QUEDARON DATOS'}`);
    console.log(fallas === 0 ? 'RESULTADO: todo bien' : `RESULTADO: ${fallas} falla(s)`);
    await pool.end();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
