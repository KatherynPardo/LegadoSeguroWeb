import { Component, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ValidadorService } from '../../services/validador.service';
import { Validacion } from '../../models/validador.model';
import { Logo } from '../../components/logo/logo';

// Portal del validador externo: entra con su correo y un código, revisa el legado liberado
// y aprueba o rechaza la entrega de los activos financieros.
@Component({
  selector: 'app-validador',
  imports: [FormsModule, RouterLink, DatePipe, Logo],
  templateUrl: './validador.html',
  styleUrls: ['../portal/portal.css', './validador.css']
})
export class ValidadorPagina implements OnInit {
  // Ingreso
  paso = signal(1);
  correo = '';
  codigo = '';
  aviso = signal('');
  error = signal('');
  cargando = signal(false);

  // Validaciones
  solicitudes = signal<Validacion[]>([]);
  cargado = signal(false);
  observaciones: Record<number, string> = {};
  enviando = signal<number | null>(null);
  mensaje = signal('');

  constructor(protected servicio: ValidadorService) {}

  ngOnInit(): void {
    if (this.servicio.ingresado()) this.cargar();
  }

  pedirCodigo(): void {
    this.error.set('');
    this.cargando.set(true);
    this.servicio.pedirCodigo(this.correo.trim().toLowerCase()).subscribe({
      next: r => {
        this.cargando.set(false);
        this.aviso.set(r.mensaje);
        this.paso.set(2);
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo conectar con el servidor');
      }
    });
  }

  entrar(): void {
    this.error.set('');
    this.cargando.set(true);
    this.servicio.entrar(this.correo.trim().toLowerCase(), this.codigo).subscribe({
      next: () => {
        this.cargando.set(false);
        this.cargar();
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo ingresar');
      }
    });
  }

  cargar(): void {
    this.servicio.getSolicitudes().subscribe(lista => {
      this.solicitudes.set(lista);
      this.cargado.set(true);
    });
  }

  decidir(v: Validacion, aprobar: boolean): void {
    const texto = aprobar
      ? '¿Apruebas la entrega de los activos financieros a los herederos? No se puede deshacer.'
      : '¿Rechazas la entrega de los activos financieros? No se puede deshacer.';
    if (!confirm(texto)) return;

    this.error.set('');
    this.mensaje.set('');
    this.enviando.set(v.id);
    this.servicio.decidir(v.id, aprobar, this.observaciones[v.id] ?? '').subscribe({
      next: r => {
        this.enviando.set(null);
        this.mensaje.set(r.mensaje);
        this.cargar();
      },
      error: err => {
        this.enviando.set(null);
        this.error.set(err.error?.mensaje ?? 'No se pudo registrar tu decisión');
      }
    });
  }

  // El rechazo exige un motivo de al menos 10 caracteres
  puedeRechazar(v: Validacion): boolean {
    return (this.observaciones[v.id] ?? '').trim().length >= 10;
  }
}
