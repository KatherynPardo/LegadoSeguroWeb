import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../core/api.config';
import { CajaCifrada, MensajePostumo, NuevaCaja, NuevoMensaje } from '../models/legado.model';

// Servicio: mensajes póstumos y cajas cifradas del propietario con sesión
@Injectable({ providedIn: 'root' })
export class LegadoService {
    private apiUrl = `${API_URL}/legado`;

    constructor(private http: HttpClient) { }

    getMensajes(): Observable<MensajePostumo[]> {
        return this.http.get<MensajePostumo[]>(`${this.apiUrl}/mensajes`);
    }

    verMensaje(id: number): Observable<{ tipo: string; titulo: string; contenido: string }> {
        return this.http.get<{ tipo: string; titulo: string; contenido: string }>(`${this.apiUrl}/mensajes/${id}`);
    }

    crearMensaje(datos: NuevoMensaje): Observable<{ id: number; mensaje: string }> {
        return this.http.post<{ id: number; mensaje: string }>(`${this.apiUrl}/mensajes`, datos);
    }

    eliminarMensaje(id: number): Observable<{ mensaje: string }> {
        return this.http.delete<{ mensaje: string }>(`${this.apiUrl}/mensajes/${id}`);
    }

    getCajas(): Observable<CajaCifrada[]> {
        return this.http.get<CajaCifrada[]>(`${this.apiUrl}/cajas`);
    }

    crearCaja(datos: NuevaCaja): Observable<{ id: number; mensaje: string }> {
        return this.http.post<{ id: number; mensaje: string }>(`${this.apiUrl}/cajas`, datos);
    }

    eliminarCaja(id: number): Observable<{ mensaje: string }> {
        return this.http.delete<{ mensaje: string }>(`${this.apiUrl}/cajas/${id}`);
    }
}
