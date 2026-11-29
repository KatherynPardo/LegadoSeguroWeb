import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../core/api.config';
import { DatosRegla, Regla, ReglaConContexto, SugerenciaInactividad, Validador } from '../models/regla.model';

// Servicio: consulta y guarda la regla de liberación del usuario con sesión
@Injectable({ providedIn: 'root' })
export class ReglaService {
    private apiUrl = `${API_URL}/reglas`;

    constructor(private http: HttpClient) { }

    getRegla(): Observable<ReglaConContexto> {
        return this.http.get<ReglaConContexto>(this.apiUrl);
    }

    getSugerencia(): Observable<SugerenciaInactividad> {
        return this.http.get<SugerenciaInactividad>(`${this.apiUrl}/sugerencia`);
    }

    guardar(datos: DatosRegla): Observable<Regla> {
        return this.http.put<Regla>(this.apiUrl, datos);
    }

    getValidador(): Observable<Validador | null> {
        return this.http.get<Validador | null>(`${this.apiUrl}/validador`);
    }

    guardarValidador(datos: Validador): Observable<{ mensaje: string }> {
        return this.http.put<{ mensaje: string }>(`${this.apiUrl}/validador`, datos);
    }
}
