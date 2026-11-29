// Avisos durante un proceso de liberación: por correo y, si la persona activó las notificaciones de la app
// instalable (M9), también como notificación push. Cada aviso queda guardado en la tabla notificacion.

import { pool } from '../config/database';
import { enviarCorreo } from './correo.service';
import { enviarPush } from './push.service';

type Destino = { idUsuario?: number; idBeneficiario?: number; correo: string };

// "url" es la pantalla que abre la notificación push (por defecto, el dashboard del propietario o el portal del heredero)
export async function notificar(destino: Destino, idProceso: number | null, asunto: string, mensaje: string, url?: string): Promise<void> {
  let estado = 'ENVIADA';
  try {
    await enviarCorreo(destino.correo, asunto, mensaje);
  } catch (error) {
    // Si el correo falla, el proceso sigue: solo se anota que el aviso no salió
    console.error('No se pudo enviar el aviso:', error);
    estado = 'FALLIDA';
  }

  // El push no frena nada: si falla, el correo ya salió
  const titulo = asunto.replace(/^LegadoSeguro: /, '');
  const resumen = mensaje.split('\n').find(l => l.trim()) ?? mensaje;
  if (destino.idUsuario) await enviarPush({ idUsuario: destino.idUsuario }, titulo, resumen, url ?? '/dashboard');
  else await enviarPush({ correoHeredero: destino.correo }, titulo, resumen, url ?? '/portal');

  await pool.query(
    `INSERT INTO notificacion (id_proceso, id_usuario_destinatario, id_beneficiario_destinatario, canal, asunto, mensaje, estado)
     VALUES ($1, $2, $3, 'CORREO', $4, $5, $6)`,
    [idProceso, destino.idUsuario ?? null, destino.idBeneficiario ?? null, asunto.slice(0, 150), mensaje.slice(0, 500), estado]
  );
}
