// Evidencia del plan de contingencia (sección 10.5 del manual). Crea un propietario temporal con datos cifrados,
// muestra qué vería un atacante, prueba la rotación de la clave (simulación, aplicada y con la clave equivocada)
// y la invalidación de sesiones al cambiar JWT_SECRET. Borra todo al final.
// Uso (carpeta backend):  npx tsx ../docs/herramientas/prueba-contingencia.ts
import { execSync } from 'child_process';
import crypto from 'crypto';
import jwt from '../../backend/node_modules/jsonwebtoken';
import { pool } from '../../backend/src/config/database';
import { JWT_SECRET } from '../../backend/src/config/env';
import { cifrar, derivarClave, descifrarCon } from '../../backend/src/utils/cifrado';

const ok = (n: string, c: boolean, d = '') => console.log(`${c ? 'OK   ' : 'FALLA'} ${n}${d ? ' | ' + d : ''}`);
const corto = (v: string | null) => (v && v.length > 28 ? v.slice(0, 28) + '…' : v);

async function main() {
  let idUsuario: number | null = null;
  try {
    const rol = (await pool.query("SELECT id_rol FROM rol WHERE nombre = 'PROPIETARIO'")).rows[0].id_rol;
    idUsuario = (await pool.query(
      `INSERT INTO usuario (id_rol, nombres, apellidos, dni, correo, password_hash, estado)
       VALUES ($1, 'Prueba', 'Contingencia', '00000088', 'prueba.contingencia@example.com', '$2a$10$hashDePrueba', 'ACTIVO') RETURNING id_usuario`, [rol])).rows[0].id_usuario;
    const tipo = (await pool.query('SELECT id_tipo FROM tipo_activo ORDER BY id_tipo LIMIT 1')).rows[0].id_tipo;
    const idActivo = (await pool.query(
      `INSERT INTO activo_digital (id_usuario, id_tipo, nombre, descripcion, monto_cifrado, indicaciones_cifradas, registrar_monto, estado)
       VALUES ($1, $2, 'Cuenta de prueba', $3, $4, $5, TRUE, 'ACTIVO') RETURNING id_activo`,
      [idUsuario, tipo, cifrar('Cuenta sueldo terminada en 1234'), cifrar('2500.00'), cifrar('Usuario: prueba / clave en el sobre azul')])).rows[0].id_activo;
    await pool.query(
      `INSERT INTO beneficiario (id_usuario_propietario, nombres, apellidos, dni, correo, parentesco, correo_verificado)
       VALUES ($1, 'Heredera', 'De Prueba', '00000099', 'heredera.prueba@example.com', 'Hija', FALSE)`, [idUsuario]);
    await pool.query(
      `INSERT INTO mensaje_postumo (id_usuario, id_beneficiario, tipo, titulo, contenido_cifrado) VALUES ($1, NULL, 'TEXTO', 'Carta de prueba', $2)`,
      [idUsuario, cifrar('Querida familia: este es un mensaje de prueba.')]);

    // 1. Qué vería un atacante que roba la base (consulta directa, sin la clave)
    console.log('\n--- 1. Lo que ve quien roba la base (sin la clave) ---');
    const u = (await pool.query('SELECT nombres, dni, correo, password_hash FROM usuario WHERE id_usuario = $1', [idUsuario])).rows[0];
    const a = (await pool.query('SELECT nombre, descripcion, monto_cifrado, indicaciones_cifradas FROM activo_digital WHERE id_activo = $1', [idActivo])).rows[0];
    const b = (await pool.query('SELECT nombres, dni, correo FROM beneficiario WHERE id_usuario_propietario = $1', [idUsuario])).rows[0];
    const m = (await pool.query('SELECT titulo, contenido_cifrado FROM mensaje_postumo WHERE id_usuario = $1', [idUsuario])).rows[0];
    console.log(`usuario.nombres=${u.nombres}  usuario.dni=${u.dni}  usuario.correo=${u.correo}  usuario.password_hash=${corto(u.password_hash)}`);
    console.log(`activo.nombre=${a.nombre}  activo.descripcion=${corto(a.descripcion)}  activo.monto_cifrado=${corto(a.monto_cifrado)}  activo.indicaciones_cifradas=${corto(a.indicaciones_cifradas)}`);
    console.log(`beneficiario.nombres=${b.nombres}  beneficiario.dni=${b.dni}  beneficiario.correo=${b.correo}`);
    console.log(`mensaje.titulo=${m.titulo}  mensaje.contenido_cifrado=${corto(m.contenido_cifrado)}`);
    ok('Montos, descripciones, indicaciones y mensajes están cifrados', [a.descripcion, a.monto_cifrado, a.indicaciones_cifradas, m.contenido_cifrado].every((v: string) => v.startsWith('enc:')));
    const otraClave = derivarClave('clave-de-un-atacante-que-no-es-la-real');
    let leyo = true; try { descifrarCon(otraClave, a.monto_cifrado); } catch { leyo = false; }
    ok('Sin la clave correcta no se puede descifrar (GCM rechaza la etiqueta)', !leyo);

    // 2. Rotación de la clave de cifrado
    console.log('\n--- 2. Rotación de la clave de cifrado (solo los datos de prueba) ---');
    const nueva = crypto.randomBytes(32).toString('hex');
    const correr = (args: string, extra: Record<string, string> = {}) => {
      try {
        return execSync(`npx tsx src/scripts/rotar-clave.ts ${args}`, { env: { ...process.env, NUEVA_ENCRYPTION_KEY: nueva, ...extra }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e: any) { return (e.stdout || '') + (e.stderr || ''); }
    };
    const sim = correr(`--solo-usuario=${idUsuario}`);
    process.stdout.write(sim);
    const antes = (await pool.query('SELECT monto_cifrado FROM activo_digital WHERE id_activo = $1', [idActivo])).rows[0].monto_cifrado;
    ok('La simulación no cambia nada en la base', antes === a.monto_cifrado);

    const mala = correr(`--aplicar --solo-usuario=${idUsuario}`, { ENCRYPTION_KEY: 'una-clave-actual-equivocada-123' });
    process.stdout.write(mala);
    const tras = (await pool.query('SELECT monto_cifrado FROM activo_digital WHERE id_activo = $1', [idActivo])).rows[0].monto_cifrado;
    ok('Con la clave actual equivocada no se cambia nada (transacción revertida)', tras === a.monto_cifrado && mala.includes('No se cambió nada'));

    const apl = correr(`--aplicar --solo-usuario=${idUsuario}`);
    process.stdout.write(apl);
    const d = (await pool.query('SELECT descripcion, monto_cifrado, indicaciones_cifradas FROM activo_digital WHERE id_activo = $1', [idActivo])).rows[0];
    const kNueva = derivarClave(nueva);
    ok('Con la clave nueva se leen los datos', descifrarCon(kNueva, d.monto_cifrado) === '2500.00' && descifrarCon(kNueva, d.descripcion) === 'Cuenta sueldo terminada en 1234',
      `monto=${descifrarCon(kNueva, d.monto_cifrado)}`);
    let viejaSirve = true; try { descifrarCon(derivarClave(process.env.ENCRYPTION_KEY as string), d.monto_cifrado); } catch { viejaSirve = false; }
    ok('La clave anterior ya no sirve para esos datos', !viejaSirve);
    const aud = (await pool.query("SELECT descripcion FROM auditoria WHERE accion = 'ROTAR_CLAVE_CIFRADO' ORDER BY id_auditoria DESC LIMIT 1")).rows[0];
    ok('La rotación queda en la auditoría (ROTAR_CLAVE_CIFRADO)', !!aud, aud?.descripcion);

    // 3. Contención: cambiar JWT_SECRET invalida todas las sesiones abiertas
    console.log('\n--- 3. Cambiar JWT_SECRET cierra las sesiones ---');
    const token = jwt.sign({ id: idUsuario }, JWT_SECRET, { expiresIn: '8h' });
    let valeAntes = true; try { jwt.verify(token, JWT_SECRET); } catch { valeAntes = false; }
    let valeDespues = true; try { jwt.verify(token, crypto.randomBytes(32).toString('hex')); } catch { valeDespues = false; }
    ok('El token vale con el secreto actual', valeAntes);
    ok('El mismo token se rechaza con un JWT_SECRET nuevo (invalid signature)', !valeDespues);
  } finally {
    if (idUsuario) {
      await pool.query("DELETE FROM auditoria WHERE accion = 'ROTAR_CLAVE_CIFRADO' AND descripcion LIKE $1", [`%(solo el usuario ${idUsuario})`]);
      await pool.query('DELETE FROM mensaje_postumo WHERE id_usuario = $1', [idUsuario]);
      await pool.query('DELETE FROM beneficiario WHERE id_usuario_propietario = $1', [idUsuario]);
      await pool.query('DELETE FROM activo_digital WHERE id_usuario = $1', [idUsuario]);
      await pool.query('DELETE FROM auditoria WHERE id_usuario = $1', [idUsuario]);
      await pool.query('DELETE FROM usuario WHERE id_usuario = $1', [idUsuario]);
      console.log('\nDatos de prueba borrados');
    }
    await pool.end();
  }
}
main().catch(e => { console.error('ERROR', e.message); process.exit(1); });
