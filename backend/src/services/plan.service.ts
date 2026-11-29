// Administración de los planes: el administrador cambia nombre, precio y límite de herederos, crea planes nuevos
// y los activa o desactiva. Hay un solo plan gratuito (tipo FREE), que siempre cuesta 0 y no se puede desactivar;
// los demás son de pago (tipo PREMIUM) y se cobran con Niubiz al precio que tenga la tabla en ese momento.

import { pool } from '../config/database';

export type DatosPlan = { nombre: string; descripcion: string | null; precio: number; limiteHerederos: number | null };

// Errores de regla de negocio: el controlador los convierte en 400, 404 o 409
export class ReglaPlan extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

// Todos los planes (también los inactivos), con cuántos usuarios los tienen hoy
export async function listarTodos() {
  const r = await pool.query(
    `SELECT p.id_plan AS id, p.nombre, p.tipo, p.precio::float8 AS precio, p.descripcion,
            p.limite_herederos AS "limiteHerederos", p.estado,
            (SELECT COUNT(*)::int FROM suscripcion s WHERE s.id_plan = p.id_plan AND s.estado = 'ACTIVA') AS suscriptores
     FROM plan p ORDER BY p.estado, p.precio, p.id_plan`
  );
  return r.rows;
}

async function auditar(idAdmin: number, accion: string, idPlan: number, descripcion: string, ip: string | null) {
  await pool.query(
    `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion, ip_origen)
     VALUES ($1, $2, 'plan', $3, $4, $5)`,
    [idAdmin, accion, idPlan, descripcion, ip]
  );
}

async function revisarNombre(nombre: string, idPlan: number | null) {
  const r = await pool.query(
    'SELECT 1 FROM plan WHERE LOWER(nombre) = LOWER($1) AND id_plan IS DISTINCT FROM $2',
    [nombre, idPlan]
  );
  if (r.rows.length > 0) throw new ReglaPlan('Ya existe un plan con ese nombre', 409);
}

const textoLimite = (n: number | null) => (n === null ? 'herederos ilimitados' : `${n} heredero(s)`);

// Los planes nuevos siempre son de pago: el gratuito es uno solo
export async function crearPlan(d: DatosPlan, idAdmin: number, ip: string | null): Promise<number> {
  if (d.precio <= 0) throw new ReglaPlan('Un plan nuevo debe tener precio: el plan gratuito ya existe', 400);
  await revisarNombre(d.nombre, null);

  const r = await pool.query(
    `INSERT INTO plan (nombre, tipo, precio, descripcion, limite_herederos)
     VALUES ($1, 'PREMIUM', $2, $3, $4) RETURNING id_plan`,
    [d.nombre, d.precio, d.descripcion, d.limiteHerederos]
  );
  const id: number = r.rows[0].id_plan;
  await auditar(idAdmin, 'CREAR_PLAN', id, `Plan ${d.nombre}: S/ ${d.precio.toFixed(2)}, ${textoLimite(d.limiteHerederos)}`, ip);
  return id;
}

// El cambio de precio vale para los pagos nuevos; los pagos ya hechos guardan su propio monto.
// Si baja el límite, los herederos que ya existen se conservan, pero no se pueden designar más.
export async function editarPlan(idPlan: number, d: DatosPlan, idAdmin: number, ip: string | null) {
  const actual = await pool.query('SELECT tipo FROM plan WHERE id_plan = $1', [idPlan]);
  if (actual.rows.length === 0) throw new ReglaPlan('El plan no existe', 404);

  const gratuito = actual.rows[0].tipo === 'FREE';
  if (gratuito && d.precio !== 0) throw new ReglaPlan('El plan gratuito debe costar S/ 0.00', 400);
  if (!gratuito && d.precio <= 0) throw new ReglaPlan('Un plan de pago debe tener un precio mayor a 0', 400);
  await revisarNombre(d.nombre, idPlan);

  await pool.query(
    'UPDATE plan SET nombre = $1, precio = $2, descripcion = $3, limite_herederos = $4 WHERE id_plan = $5',
    [d.nombre, d.precio, d.descripcion, d.limiteHerederos, idPlan]
  );
  await auditar(idAdmin, 'EDITAR_PLAN', idPlan, `Plan ${d.nombre}: S/ ${d.precio.toFixed(2)}, ${textoLimite(d.limiteHerederos)}`, ip);
}

// Un plan inactivo deja de ofrecerse (landing y Suscripción); quien ya lo tiene lo conserva
export async function cambiarEstadoPlan(idPlan: number, estado: 'ACTIVO' | 'INACTIVO', idAdmin: number, ip: string | null) {
  const actual = await pool.query('SELECT tipo, nombre FROM plan WHERE id_plan = $1', [idPlan]);
  if (actual.rows.length === 0) throw new ReglaPlan('El plan no existe', 404);
  if (actual.rows[0].tipo === 'FREE' && estado === 'INACTIVO') {
    throw new ReglaPlan('El plan gratuito no se puede desactivar: es el de todos los usuarios sin suscripción', 400);
  }

  await pool.query('UPDATE plan SET estado = $1 WHERE id_plan = $2', [estado, idPlan]);
  await auditar(idAdmin, estado === 'ACTIVO' ? 'ACTIVAR_PLAN' : 'DESACTIVAR_PLAN', idPlan,
    `Plan ${actual.rows[0].nombre} ${estado === 'ACTIVO' ? 'activado' : 'desactivado'}`, ip);
}
