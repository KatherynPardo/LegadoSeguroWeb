import { Component, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_URL } from '../../core/api.config';
import { Logo } from '../../components/logo/logo';

// M10 · "Sigo aquí": el propietario llega desde el correo de alerta y confirma con un botón que está bien.
// No se confirma al abrir el enlace: algunos correos revisan los enlaces solos y lo gastarían.
@Component({
  selector: 'app-sigo-aqui',
  imports: [RouterLink, Logo],
  templateUrl: './sigo-aqui.html',
  styleUrls: ['../portal/portal.css']
})
export class SigoAqui {
  token: string;
  mensaje = signal('');
  error = signal('');
  enviando = signal(false);

  constructor(route: ActivatedRoute, private http: HttpClient) {
    this.token = route.snapshot.queryParamMap.get('t') ?? '';
  }

  confirmar(): void {
    this.error.set('');
    this.enviando.set(true);
    this.http.post<{ mensaje: string }>(`${API_URL}/sigo-aqui`, { token: this.token }).subscribe({
      next: r => {
        this.enviando.set(false);
        this.mensaje.set(r.mensaje);
      },
      error: err => {
        this.enviando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo confirmar');
      }
    });
  }
}
