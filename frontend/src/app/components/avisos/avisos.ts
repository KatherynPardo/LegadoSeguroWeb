import { Component, OnInit, input, signal } from '@angular/core';
import { AvisosService, Quien } from '../../services/avisos.service';

// Tarjeta "Notificaciones y app" (mejora M9): instalar la app y activar los avisos en este dispositivo.
// Se usa en el Dashboard (propietario) y en el portal (heredero).
@Component({
  selector: 'app-avisos',
  templateUrl: './avisos.html',
  styleUrl: './avisos.css'
})
export class Avisos implements OnInit {
  quien = input<Quien>('propietario');
  activas = signal(false);
  ocupado = signal(false);
  mensaje = signal('');
  error = signal('');

  constructor(protected avisos: AvisosService) {}

  async ngOnInit(): Promise<void> {
    this.activas.set(await this.avisos.suscrito());
    if (this.activas()) {
      // Mantiene el servidor al día con este dispositivo; si falla, la tarjeta sigue igual
      try { await this.avisos.sincronizar(this.quien()); } catch { /* sin conexión o sesión vencida */ }
    }
  }

  private async hacer(accion: () => Promise<string>, activas: boolean | null): Promise<void> {
    this.ocupado.set(true);
    this.mensaje.set('');
    this.error.set('');
    try {
      this.mensaje.set(await accion());
      if (activas !== null) this.activas.set(activas);
    } catch (e: any) {
      this.error.set(e?.error?.mensaje ?? (this.avisos.permiso === 'denied'
        ? 'El navegador tiene bloqueadas las notificaciones de este sitio: habilítalas en el candado junto a la dirección.'
        : 'No se pudo completar. Intenta de nuevo.'));
    } finally {
      this.ocupado.set(false);
    }
  }

  activar(): void { this.hacer(() => this.avisos.activar(this.quien()), true); }
  desactivar(): void { this.hacer(() => this.avisos.desactivar(this.quien()), false); }
  probar(): void { this.hacer(() => this.avisos.probar(this.quien()), null); }
  instalar(): void { this.avisos.instalar(); }
}
