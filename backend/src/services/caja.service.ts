// M7 · Llave compartida (prototipo): el propietario cifra un secreto EN SU NAVEGADOR con AES-GCM (Web Crypto)
// y la llave se reparte entre sus herederos con el esquema de Shamir (k de N). El servidor recibe y guarda solo
// el texto cifrado y la huella SHA-256 de cada parte: nunca la llave ni las partes. Ni el sistema ni quien robe
// la base puede abrir la caja; solo k herederos juntando sus partes, cuando el legado ya se liberó.

import { pool } from '../config/database';

export const MAX_CAJAS = 5;

export class ReglaCaja extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

export type DatosCaja = {
  titulo: string;
  contenido: string; // base64 del texto cifrado
  iv: string;        // base64 de 12 bytes
  minimo: number;    // k
  partes: { idBeneficiario: number; huella: string }[]; // una por heredero (N)
};

export async function listarCajas(idUsuario: number) {
  const r = await pool.query(
    `SELECT c.id_caja AS id, c.titulo, c.minimo_partes AS minimo, c.total_partes AS total, c.fecha_registro AS fecha,
            ARRAY(SELECT b.nombres || ' ' || b.apellidos FROM parte_llave p JOIN beneficiario b ON b.id_beneficiario = p.id_beneficiario
                  WHERE p.id_caja = c.id_caja ORDER BY b.nombres) AS herederos
     FROM caja_cifrada c WHERE c.id_usuario = $1 ORDER BY c.fecha_registro DESC`,
    [idUsuario]
  );
  return r.rows;
}

export async function crearCaja(idUsuario: number, d: DatosCaja): Promise<number> {
  const total = await pool.query('SELECT COUNT(*)::int AS n FROM caja_cifrada WHERE id_usuario = $1', [idUsuario]);
  if (total.rows[0].n >= MAX_CAJAS) throw new ReglaCaja(`Puedes tener hasta ${MAX_CAJAS} cajas cifradas`, 409);

  const ids = d.partes.map(p => p.idBeneficiario);
  const propios = await pool.query(
    "SELECT COUNT(*)::int AS n FROM beneficiario WHERE id_beneficiario = ANY($1) AND id_usuario_propietario = $2 AND estado = 'ACTIVO'",
    [ids, idUsuario]
  );
  if (propios.rows[0].n !== ids.length) throw new ReglaCaja('Todas las partes deben ser para herederos tuyos', 400);

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const c = await cliente.query(
      `INSERT INTO caja_cifrada (id_usuario, titulo, contenido, iv, minimo_partes, total_partes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id_caja`,
      [idUsuario, d.titulo, d.contenido, d.iv, d.minimo, d.partes.length]
    );
    const idCaja = c.rows[0].id_caja;
    for (const p of d.partes) {
      await cliente.query('INSERT INTO parte_llave (id_caja, id_beneficiario, huella) VALUES ($1, $2, $3)', [idCaja, p.idBeneficiario, p.huella]);
    }
    await cliente.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
       VALUES ($1, 'CREAR_CAJA', 'caja_cifrada', $2, $3)`,
      [idUsuario, idCaja, `Caja cifrada "${d.titulo}": se abre con ${d.minimo} de ${d.partes.length} partes`]
    );
    await cliente.query('COMMIT');
    return idCaja;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

export async function eliminarCaja(idCaja: number, idUsuario: number) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const c = await cliente.query('SELECT titulo FROM caja_cifrada WHERE id_caja = $1 AND id_usuario = $2', [idCaja, idUsuario]);
    if (c.rows.length === 0) throw new ReglaCaja('La caja no existe', 404);
    await cliente.query('DELETE FROM parte_llave WHERE id_caja = $1', [idCaja]);
    await cliente.query('DELETE FROM caja_cifrada WHERE id_caja = $1', [idCaja]);
    await cliente.query(
      `INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, descripcion)
       VALUES ($1, 'ELIMINAR_CAJA', 'caja_cifrada', $2, $3)`,
      [idUsuario, idCaja, `Caja cifrada eliminada: ${c.rows[0].titulo}`]
    );
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

// Para el heredero, cuando el legado ya se liberó: las cajas en las que recibió una parte.
// Van las huellas de todas las partes para que su navegador avise si alguien escribió mal la suya.
export async function cajasParaHeredero(idUsuario: number, idBeneficiario: number) {
  const r = await pool.query(
    `SELECT c.id_caja AS id, c.titulo, c.contenido, c.iv, c.minimo_partes AS minimo, c.total_partes AS total,
            ARRAY(SELECT p2.huella FROM parte_llave p2 WHERE p2.id_caja = c.id_caja) AS huellas,
            ARRAY(SELECT b.nombres FROM parte_llave p3 JOIN beneficiario b ON b.id_beneficiario = p3.id_beneficiario
                  WHERE p3.id_caja = c.id_caja ORDER BY b.nombres) AS herederos
     FROM caja_cifrada c
     JOIN parte_llave p ON p.id_caja = c.id_caja AND p.id_beneficiario = $2
     WHERE c.id_usuario = $1 ORDER BY c.fecha_registro`,
    [idUsuario, idBeneficiario]
  );
  return r.rows;
}
