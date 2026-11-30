import { Component, computed, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { Logo } from '../logo/logo';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, Logo],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css'
})
export class Sidebar {
  esAdmin = computed(() => this.auth.esAdmin());

  nombre = computed(() => {
    const u = this.auth.usuario();
    return u ? `${u.nombres} ${u.apellidos}` : '';
  });

  iniciales = computed(() => {
    const u = this.auth.usuario();
    return u ? (u.nombres[0] + u.apellidos[0]).toUpperCase() : '';
  });

  // Menú hamburguesa (solo se ve en el celular)
  abierto = signal(false);

  constructor(private auth: AuthService) {}

  // Al elegir una opción en el celular, el menú se cierra solo
  cerrarAlNavegar(evento: Event): void {
    if ((evento.target as HTMLElement).closest('a, button')) this.abierto.set(false);
  }

  salir(): void {
    this.auth.logout();
  }
}
