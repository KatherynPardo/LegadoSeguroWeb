import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../core/api.config';

// Quién activa los avisos: el propietario (su sesión normal) o el heredero (sesión del portal)
export type Quien = 'propietario' | 'heredero';

// Evento que el navegador lanza cuando la app se puede instalar (no está en los tipos de TypeScript)
interface EventoInstalar extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// App instalable y notificaciones push (mejora M9)
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private eventoInstalar: EventoInstalar | null = null;
  puedeInstalar = signal(false);
  instalada = signal(window.matchMedia('(display-mode: standalone)').matches);

  constructor(private http: HttpClient, private swPush: SwPush) {
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault(); // se ofrece con nuestro botón, no con el aviso automático
      this.eventoInstalar = e as EventoInstalar;
      this.puedeInstalar.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.instalada.set(true);
      this.puedeInstalar.set(false);
    });
  }

  // El service worker solo corre en la versión compilada (publicada); con ng serve no hay notificaciones
  get soportado(): boolean {
    return this.swPush.isEnabled && 'Notification' in window;
  }

  get permiso(): NotificationPermission {
    return 'Notification' in window ? Notification.permission : 'denied';
  }

  async instalar(): Promise<void> {
    if (!this.eventoInstalar) return;
    await this.eventoInstalar.prompt();
    await this.eventoInstalar.userChoice;
    this.eventoInstalar = null;
    this.puedeInstalar.set(false);
  }

  // ¿Este navegador ya tiene una suscripción activa?
  async suscrito(): Promise<boolean> {
    if (!this.soportado) return false;
    return (await firstValueFrom(this.swPush.subscription)) !== null;
  }

  private ruta(quien: Quien): string {
    return quien === 'propietario' ? `${API_URL}/notificaciones/suscripcion` : `${API_URL}/portal/notificaciones`;
  }

  // Pide permiso al navegador, crea la suscripción con la clave del servidor y la registra
  async activar(quien: Quien): Promise<string> {
    const { clave } = await firstValueFrom(this.http.get<{ clave: string }>(`${API_URL}/notificaciones/clave`));
    const suscripcion = await this.swPush.requestSubscription({ serverPublicKey: clave });
    const r = await firstValueFrom(this.http.post<{ mensaje: string }>(this.ruta(quien), { suscripcion: suscripcion.toJSON() }));
    return r.mensaje;
  }

  // Si este navegador ya tiene una suscripción, la vuelve a registrar a nombre de quien tiene la sesión.
  // Cubre dos casos: el servidor la borró (por ejemplo, al depurar datos) o en el mismo navegador entró
  // otra persona (cada navegador tiene una sola suscripción, y el aviso debe llegarle a quien lo usa ahora).
  async sincronizar(quien: Quien): Promise<boolean> {
    if (!this.soportado || this.permiso !== 'granted') return false;
    const actual = await firstValueFrom(this.swPush.subscription);
    if (!actual) return false;
    await firstValueFrom(this.http.post(this.ruta(quien), { suscripcion: actual.toJSON() }));
    return true;
  }

  async desactivar(quien: Quien): Promise<string> {
    const actual = await firstValueFrom(this.swPush.subscription);
    if (actual) {
      await firstValueFrom(this.http.delete<{ mensaje: string }>(this.ruta(quien), { body: { endpoint: actual.endpoint } }));
      await this.swPush.unsubscribe();
    }
    return 'Notificaciones desactivadas en este dispositivo';
  }

  async probar(quien: Quien): Promise<string> {
    const ruta = quien === 'propietario' ? `${API_URL}/notificaciones/prueba` : `${API_URL}/portal/notificaciones/prueba`;
    const r = await firstValueFrom(this.http.post<{ mensaje: string }>(ruta, {}));
    return r.mensaje;
  }
}
