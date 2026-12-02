import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../core/api.config';
import { DatosPlan, PlanAdmin } from '../models/suscripcion.model';
import { AlertaInactividad, BandejaPagos, ObjecionAdmin, ProcesoEnEspera, ReclamoAdmin, ReporteFallecimiento, RegistroAuditoria, ResumenMonitoreo, UsuarioAdmin } from '../models/auth.model';

// Servicio: administración de usuarios (solo rol ADMINISTRADOR)
@Injectable({ providedIn: 'root' })
export class AdminService {
    private apiUrl = `${API_URL}/admin`;

    constructor(private http: HttpClient) { }

    getUsuarios(): Observable<UsuarioAdmin[]> {
        return this.http.get<UsuarioAdmin[]>(`${this.apiUrl}/usuarios`);
    }

    getAuditoria(): Observable<RegistroAuditoria[]> {
        return this.http.get<RegistroAuditoria[]>(`${this.apiUrl}/auditoria`);
    }

    getAlertas(): Observable<AlertaInactividad[]> {
        return this.http.get<AlertaInactividad[]>(`${this.apiUrl}/alertas`);
    }

    // Revisa ahora mismo la inactividad de todos los usuarios, sin esperar la revisión de cada hora
    ejecutarMonitoreo(): Observable<ResumenMonitoreo> {
        return this.http.post<ResumenMonitoreo>(`${this.apiUrl}/monitoreo/ejecutar`, {});
    }

    // Solo para pruebas: vence ya el plazo de una alerta
    adelantarAlerta(id: number): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/alertas/${id}/adelantar`, {});
    }

    // Procesos en la espera final, con la fecha desde la que se liberan
    getProcesosEnEspera(): Observable<ProcesoEnEspera[]> {
        return this.http.get<ProcesoEnEspera[]>(`${this.apiUrl}/procesos-espera`);
    }

    // Solo para pruebas y la demostración: termina ya la espera final de un proceso
    adelantarEspera(id: number): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/procesos/${id}/adelantar-espera`, {});
    }

    // Solo para la demostración: envía ya la alerta de inactividad (correo y notificación push)
    // Solo pruebas: adelanta una etapa el vencimiento de la membresía de pago del usuario
    adelantarMembresia(idUsuario: number): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/usuarios/${idUsuario}/adelantar-membresia`, {});
    }

    simularInactividad(idUsuario: number): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/usuarios/${idUsuario}/simular-inactividad`, {});
    }

    cambiarEstado(id: number, estado: 'ACTIVO' | 'INACTIVO'): Observable<{ mensaje: string }> {
        return this.http.patch<{ mensaje: string }>(`${this.apiUrl}/usuarios/${id}/estado`, { estado });
    }

    // ---- Planes ----
    getPlanes(): Observable<PlanAdmin[]> {
        return this.http.get<PlanAdmin[]>(`${this.apiUrl}/planes`);
    }

    crearPlan(datos: DatosPlan): Observable<{ id: number }> {
        return this.http.post<{ id: number }>(`${this.apiUrl}/planes`, datos);
    }

    editarPlan(id: number, datos: DatosPlan): Observable<{ mensaje: string }> {
        return this.http.put<{ mensaje: string }>(`${this.apiUrl}/planes/${id}`, datos);
    }

    cambiarEstadoPlan(id: number, estado: 'ACTIVO' | 'INACTIVO'): Observable<{ mensaje: string }> {
        return this.http.patch<{ mensaje: string }>(`${this.apiUrl}/planes/${id}/estado`, { estado });
    }

    // ---- Pagos y libro de reclamaciones ----
    getPagos(): Observable<BandejaPagos> {
        return this.http.get<BandejaPagos>(`${this.apiUrl}/pagos`);
    }

    descargarComprobante(numeroPedido: number): Observable<Blob> {
        return this.http.get(`${this.apiUrl}/pagos/${numeroPedido}/comprobante`, { responseType: 'blob' });
    }

    getReclamos(): Observable<ReclamoAdmin[]> {
        return this.http.get<ReclamoAdmin[]>(`${this.apiUrl}/reclamos`);
    }

    atenderReclamo(id: number): Observable<{ mensaje: string }> {
        return this.http.patch<{ mensaje: string }>(`${this.apiUrl}/reclamos/${id}/en-proceso`, {});
    }

    responderReclamo(id: number, respuesta: string): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/reclamos/${id}/respuesta`, { respuesta });
    }

    // ---- Objeciones (el admin las resuelve si el titular no puede) ----
    getObjeciones(): Observable<ObjecionAdmin[]> {
        return this.http.get<ObjecionAdmin[]>(`${this.apiUrl}/objeciones`);
    }

    resolverObjecion(id: number, decision: 'DESESTIMAR' | 'CANCELAR_PROCESO', nota: string): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/objeciones/${id}/resolver`, { decision, nota });
    }

    // ---- Reportes de fallecimiento ----
    getFallecimientos(): Observable<ReporteFallecimiento[]> {
        return this.http.get<ReporteFallecimiento[]>(`${this.apiUrl}/fallecimientos`);
    }

    aprobarFallecimiento(id: number): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/fallecimientos/${id}/aprobar`, {});
    }

    rechazarFallecimiento(id: number, observacion: string): Observable<{ mensaje: string }> {
        return this.http.post<{ mensaje: string }>(`${this.apiUrl}/fallecimientos/${id}/rechazar`, { observacion });
    }
}
