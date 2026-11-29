import { Component, OnInit, computed, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Logo } from '../../components/logo/logo';
import { CONTACTO, REDES } from '../../core/legal';
import { SuscripcionService } from '../../services/suscripcion.service';
import { Plan } from '../../models/suscripcion.model';

// Página de inicio pública: explica qué es LegadoSeguro, cómo protege los datos y cuánto cuesta.
@Component({
  selector: 'app-landing',
  imports: [RouterLink, DecimalPipe, Logo],
  templateUrl: './landing.html',
  styleUrl: './landing.css'
})
export class Landing implements OnInit {
  contacto = CONTACTO; // se cambia en core/legal.ts
  redes = REDES;
  telefonoEnlace = `tel:+51${CONTACTO.telefono.replace(/\s/g, '')}`;
  anio = new Date().getFullYear();
  planes = signal<Plan[]>([]);
  // Se resalta el plan más completo (los planes llegan ordenados por precio)
  destacado = computed(() => this.planes().at(-1)?.id ?? null);

  constructor(private suscripcionService: SuscripcionService) {}

  ngOnInit(): void {
    // Si la consulta falla, la página se ve igual y la sección de planes invita a crear la cuenta
    this.suscripcionService.getPlanes().subscribe({ next: p => this.planes.set(p), error: () => this.planes.set([]) });
  }

  // Desplazamiento suave a una sección de la misma página
  ir(evento: Event, id: string): void {
    evento.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }
}
