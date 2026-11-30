// Notificaciones push de la app instalable (mejora M9): avisos que llegan al celular o a la computadora
// aunque la app esté cerrada. Complementan al correo, no lo reemplazan.
// Se firman con las claves VAPID del .env; sin ellas, el sistema funciona igual pero sin push.

import webpush from 'web-push';
import { pool } from '../config/database';
import { VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '../config/env';

// Una clave mal pegada (comillas, espacios, sin "mailto:") no debe tumbar todo el backend: solo se desactiva el push
let activo = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (activo) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY!, VAPID_PRIVATE_KEY!);
  } catch (e) {
    activo = false;
    console.error('Notificaciones push desactivadas, claves VAPID inválidas:', (e as Error).message);
  }
}

export class ReglaPush extends Error {
  constructor(mensaje: string, public estado: number) {
    super(mensaje);
  }
}

export type Suscripcion = { endpoint: string; keys: { p256dh: string; auth: string } };
export type DuenoPush = { idUsuario: number } | { correoHeredero: string };

export function clavePublica(): string | null {
  return activo ? VAPID_PUBLIC_KEY! : null;
}

// Valida lo que entrega el navegador (PushSubscription.toJSON())
export function leerSuscripcion(valor: unknown): Suscripcion | null {
  const s = valor as Suscripcion;
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\/\S{10,800}$/.test(s.endpoint)) return null;
  if (typeof s.keys?.p256dh !== 'string' || typeof s.keys?.auth !== 'string') return null;
  if (s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

// Guarda el dispositivo; si ya existía (el mismo navegador), pasa a ser de quien se suscribió ahora
export async function guardarSuscripcion(dueno: DuenoPush, s: Suscripcion) {
  const idUsuario = 'idUsuario' in dueno ? dueno.idUsuario : null;
  const correo = 'correoHeredero' in dueno ? dueno.correoHeredero : null;
  await pool.query(
    `INSERT INTO suscripcion_push (id_usuario, correo_heredero, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE SET id_usuario = $1, correo_heredero = $2, p256dh = $4, auth = $5, fecha_registro = NOW()`,
    [idUsuario, correo, s.endpoint, s.keys.p256dh, s.keys.auth]
  );
}

export async function quitarSuscripcion(endpoint: string) {
  await pool.query('DELETE FROM suscripcion_push WHERE endpoint = $1', [endpoint]);
}

export async function contarDispositivos(dueno: DuenoPush): Promise<number> {
  const r = 'idUsuario' in dueno
    ? await pool.query('SELECT COUNT(*)::int AS n FROM suscripcion_push WHERE id_usuario = $1', [dueno.idUsuario])
    : await pool.query('SELECT COUNT(*)::int AS n FROM suscripcion_push WHERE LOWER(correo_heredero) = LOWER($1)', [dueno.correoHeredero]);
  return r.rows[0].n;
}

// Envía el aviso a todos los dispositivos de esa persona. "url" es la pantalla que se abre al tocarlo.
// Los dispositivos que ya no existen (el usuario quitó el permiso o desinstaló) se borran solos.
// Nunca lanza error: si el push falla, el correo ya salió y el proceso sigue.
export async function enviarPush(dueno: DuenoPush, titulo: string, cuerpo: string, url: string): Promise<number> {
  if (!activo) return 0;
  try {
    const r = 'idUsuario' in dueno
      ? await pool.query('SELECT endpoint, p256dh, auth FROM suscripcion_push WHERE id_usuario = $1', [dueno.idUsuario])
      : await pool.query('SELECT endpoint, p256dh, auth FROM suscripcion_push WHERE LOWER(correo_heredero) = LOWER($1)', [dueno.correoHeredero]);

    // Formato que entiende el service worker de Angular: al tocar el aviso abre (o enfoca) la app en "url"
    const datos = JSON.stringify({
      notification: {
        title: titulo,
        body: cuerpo.length > 180 ? cuerpo.slice(0, 177) + '...' : cuerpo,
        icon: '/icons/icono-192.png',
        badge: '/icons/icono-96.png',
        lang: 'es-PE',
        data: { onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url } } }
      }
    });

    let enviados = 0;
    for (const s of r.rows) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, datos, { TTL: 86400 });
        enviados++;
      } catch (error: any) {
        if (error?.statusCode === 404 || error?.statusCode === 410) await quitarSuscripcion(s.endpoint);
        else console.error('No se pudo enviar el push:', error?.statusCode ?? error);
      }
    }
    return enviados;
  } catch (error) {
    console.error('Error al enviar las notificaciones push:', error);
    return 0;
  }
}
