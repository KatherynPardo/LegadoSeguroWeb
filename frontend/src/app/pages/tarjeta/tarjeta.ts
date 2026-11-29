import { Component, OnInit, signal } from '@angular/core';
import { PerfilService } from '../../services/perfil.service';
import { TarjetaEmergencia } from '../../models/perfil.model';
import { Logo } from '../../components/logo/logo';

// M11 · Tarjeta de emergencia: hoja imprimible con las instrucciones para el heredero y un QR al portal.
// Se deja junto a los papeles importantes. No contiene datos sensibles.
@Component({
  selector: 'app-tarjeta',
  imports: [Logo],
  templateUrl: './tarjeta.html',
  styleUrl: './tarjeta.css'
})
export class Tarjeta implements OnInit {
  datos = signal<TarjetaEmergencia | null>(null);
  error = signal('');

  constructor(private perfil: PerfilService) {}

  ngOnInit(): void {
    this.perfil.getTarjeta().subscribe({
      next: d => this.datos.set(d),
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo preparar la tarjeta')
    });
  }

  // "Ana (Hija/o), Luis (Hermano/a)"
  nombres(d: TarjetaEmergencia): string {
    return d.herederos.map(h => `${h.nombres} (${h.parentesco})`).join(', ');
  }

  imprimir(): void {
    window.print();
  }
}
