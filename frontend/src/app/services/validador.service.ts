import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { API_URL } from '../core/api.config';
import { SesionValidador, Validacion } from '../models/validador.model';

const CLAVE_TOKEN = 'lg_validador_token';
const CLAVE_VALIDADOR = 'lg_validador';

// Servicio del portal del validador externo. Su sesión va en otras claves del navegador,
// separada de la del propietario y de la del heredero.
@Injectable({ providedIn: 'root' })
export class ValidadorService {
    private apiUrl = `${API_URL}/validador`;

    validador = signal<SesionValidador['validador'] | null>(this.leerValidador());
    ingresado = computed(() => this.validador() !== null);

    constructor(private http: HttpClient, private router: Router) { }

    pedirCodigo(correo: string): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/codigo`, { correo });
    }

    entrar(correo: string, codigo: string): Observable<SesionValidador> {
        return this.http.post<SesionValidador>(`${this.apiUrl}/entrar`, { correo, codigo }).pipe(
            tap(sesion => {
                localStorage.setItem(CLAVE_TOKEN, sesion.token);
                localStorage.setItem(CLAVE_VALIDADOR, JSON.stringify(sesion.validador));
                this.validador.set(sesion.validador);
            })
        );
    }

    getSolicitudes(): Observable<Validacion[]> {
        return this.http.get<Validacion[]>(`${this.apiUrl}/solicitudes`);
    }

    decidir(id: number, aprobar: boolean, observacion: string): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/solicitudes/${id}/decision`, { aprobar, observacion: observacion || null });
    }

    salir(): void {
        localStorage.removeItem(CLAVE_TOKEN);
        localStorage.removeItem(CLAVE_VALIDADOR);
        this.validador.set(null);
        this.router.navigate(['/validador']);
    }

    getToken(): string | null {
        return localStorage.getItem(CLAVE_TOKEN);
    }

    private leerValidador(): SesionValidador['validador'] | null {
        try {
            const texto = localStorage.getItem(CLAVE_VALIDADOR);
            return texto && localStorage.getItem(CLAVE_TOKEN) ? JSON.parse(texto) : null;
        } catch {
            return null;
        }
    }
}
