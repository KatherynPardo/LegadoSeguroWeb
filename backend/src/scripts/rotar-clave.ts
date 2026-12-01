// Plan de contingencia: rota la clave de cifrado (ENCRYPTION_KEY) si se sospecha que se filtró.
// Descifra cada dato cifrado con la clave actual y lo vuelve a cifrar con la nueva, todo en UNA transacción:
// si un solo dato falla, no se cambia nada. Después comprueba que todo se lee con la clave nueva.
//
// Uso (carpeta backend; la clave nueva se pasa como variable de entorno, nunca se escribe en el código):
//   NUEVA_ENCRYPTION_KEY=... npm run rotar-clave                 -> simulación: cuenta y verifica, no escribe
//   NUEVA_ENCRYPTION_KEY=... npm run rotar-clave -- --aplicar    -> rota de verdad
//   ... -- --aplicar --solo-usuario=N                            -> solo los datos de un propietario (pruebas)
// Después de aplicar: poner la clave nueva en backend/.env y en Vercel (ENCRYPTION_KEY) y volver a desplegar.

import { pool } from '../config/database';
import { ENCRYPTION_KEY } from '../config/env';
import { cifrarCon, derivarClave, descifrarCon } from '../utils/cifrado';

// Cada columna cifrada del sistema, con su llave primaria y cómo filtrar por propietario
const COLUMNAS = [
  { tabla: 'activo_digital', pk: 'id_activo', col: 'descripcion', dueno: 'id_usuario = $1' },
  { tabla: 'activo_digital', pk: 'id_activo', col: 'monto_cifrado', dueno: 'id_usuario = $1' },
  { tabla: 'activo_digital', pk: 'id_activo', col: 'indicaciones_cifradas', dueno: 'id_usuario = $1' },
  { tabla: 'historial_monto', pk: 'id_historial', col: 'monto_cifrado', dueno: 'id_activo IN (SELECT id_activo FROM activo_digital WHERE id_usuario = $1)' },
  { tabla: 'mensaje_postumo', pk: 'id_mensaje', col: 'contenido_cifrado', dueno: 'id_usuario = $1' },
  { tabla: 'verificacion_beneficiario', pk: "id_proceso::text || '-' || id_beneficiario::text", col: 'selfie_cifrada',
    dueno: 'id_beneficiario IN (SELECT id_beneficiario FROM beneficiario WHERE id_usuario_propietario = $1)' }
];

async function main() {
  const nueva = process.env.NUEVA_ENCRYPTION_KEY;
  const aplicar = process.argv.includes('--aplicar');
  const solo = process.argv.find(a => a.startsWith('--solo-usuario='));
  const idUsuario = solo ? Number(solo.split('=')[1]) : null;

  if (!nueva || nueva.length < 24) throw new Error('Falta NUEVA_ENCRYPTION_KEY (mínimo 24 caracteres)');
  if (nueva === ENCRYPTION_KEY) throw new Error('La clave nueva es igual a la actual');
  const vieja = derivarClave(ENCRYPTION_KEY);
  const nuevaClave = derivarClave(nueva);

  const cliente = await pool.connect();
  let total = 0;
  try {
    await cliente.query('BEGIN');
    for (const c of COLUMNAS) {
      const filtro = idUsuario ? ` AND ${c.dueno}` : '';
      const filas = await cliente.query(
        `SELECT ${c.pk} AS pk, ${c.col} AS valor FROM ${c.tabla} WHERE ${c.col} LIKE 'enc:%'${filtro}`,
        idUsuario ? [idUsuario] : []
      );
      for (const f of filas.rows) {
        const texto = descifrarCon(vieja, f.valor) as string; // si la clave actual no es la correcta, falla aquí
        if (aplicar) {
          await cliente.query(`UPDATE ${c.tabla} SET ${c.col} = $1 WHERE ${c.pk} = $2`, [cifrarCon(nuevaClave, texto), f.pk]);
        }
      }
      if (filas.rows.length) console.log(`${String(filas.rows.length).padStart(5)}  ${c.tabla}.${c.col}`);
      total += filas.rows.length;
    }

    if (aplicar) {
      // Verificación antes de confirmar: todo debe leerse con la clave nueva
      for (const c of COLUMNAS) {
        const filtro = idUsuario ? ` AND ${c.dueno}` : '';
        const filas = await cliente.query(`SELECT ${c.col} AS valor FROM ${c.tabla} WHERE ${c.col} LIKE 'enc:%'${filtro}`, idUsuario ? [idUsuario] : []);
        for (const f of filas.rows) descifrarCon(nuevaClave, f.valor);
      }
      await cliente.query(
        `INSERT INTO auditoria (accion, entidad, descripcion) VALUES ('ROTAR_CLAVE_CIFRADO', 'sistema', $1)`,
        [`Rotación de la clave de cifrado: ${total} dato(s) cifrados de nuevo${idUsuario ? ` (solo el usuario ${idUsuario})` : ''}`]
      );
      await cliente.query('COMMIT');
      console.log(`Rotación aplicada: ${total} dato(s). Ahora pon la clave nueva en backend/.env y en Vercel, y vuelve a desplegar.`);
    } else {
      await cliente.query('ROLLBACK');
      console.log(`Simulación: ${total} dato(s) se descifran bien con la clave actual. Para rotar, agrega --aplicar.`);
    }
  } catch (e) {
    await cliente.query('ROLLBACK');
    console.error('No se cambió nada:', (e as Error).message);
    process.exitCode = 1;
  } finally {
    cliente.release();
    await pool.end();
  }
}

main();
