import { Component, OnInit, computed, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { DatePipe, DecimalPipe } from '@angular/common';
import { DatosPlan, PlanAdmin } from '../../models/suscripcion.model';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../services/admin.service';
import { DocumentoService } from '../../services/documento.service';
import { ActivoService } from '../../services/activo.service';
import { TipoActivo } from '../../models/activo.model';
import { DatosRequisito, Requisito } from '../../models/documento.model';
import { Modal } from '../../components/modal/modal';
import { AuthService } from '../../services/auth.service';
import { AlertaInactividad, BandejaPagos, ObjecionAdmin, ProcesoEnEspera, ReclamoAdmin, RegistroAuditoria, ReporteFallecimiento, ResumenMonitoreo, UsuarioAdmin } from '../../models/auth.model';

@Component({
  selector: 'app-admin',
  imports: [DatePipe, DecimalPipe, FormsModule, Modal],
  templateUrl: './admin.html',
  styleUrl: './admin.css'
})
export class Admin implements OnInit {
  usuarios = signal<UsuarioAdmin[]>([]);
  auditoria = signal<RegistroAuditoria[]>([]);
  cargado = signal(false);
  error = signal('');

  // Monitoreo de inactividad
  alertas = signal<AlertaInactividad[]>([]);
  procesosEspera = signal<ProcesoEnEspera[]>([]);
  resumen = signal<ResumenMonitoreo | null>(null);
  ejecutando = signal(false);
  mensajeMonitoreo = signal('');

  // Demostración: simular la inactividad de un propietario
  idDemo: number | null = null;
  simulando = signal(false);
  propietarios = computed(() => this.usuarios().filter(u => u.rol === 'PROPIETARIO' && u.estado === 'ACTIVO'));

  // Catálogo de documentos que se les pide a los herederos
  requisitos = signal<Requisito[]>([]);
  tiposActivo = signal<TipoActivo[]>([]);
  mostrarRequisito = signal(false);
  editandoRequisito: Requisito | null = null;
  formRequisito: DatosRequisito = { nombre: '', descripcion: '', obligatorio: false, tipos: [] };
  errorRequisito = signal('');

  // Pestañas de la pantalla
  pestanas = ['Usuarios', 'Planes', 'Pagos', 'Reclamos', 'Fallecimientos', 'Objeciones', 'Monitoreo', 'Documentos', 'Auditoría'] as const;

  // Reportes de fallecimiento enviados por los herederos
  reportes = signal<ReporteFallecimiento[]>([]);
  reporteAbierto = signal<ReporteFallecimiento | null>(null);
  motivoRechazo = '';
  errorReporte = signal('');
  mensajeReporte = signal('');
  reportesPendientes = computed(() => this.reportes().filter(r => r.estado === 'PENDIENTE').length);
  pestana = signal<(typeof this.pestanas)[number]>('Usuarios');

  // Objeciones de los herederos: el admin las resuelve si el titular falleció o no responde
  objeciones = signal<ObjecionAdmin[]>([]);
  objecionAbierta = signal<ObjecionAdmin | null>(null);
  notaObjecion = '';
  errorObjecion = signal('');
  mensajeObjecion = signal('');
  confirmandoCancelar = signal(false);
  objecionesAbiertas = computed(() => this.objeciones().filter(o => o.estado === 'ABIERTA' && !o.procesoCerrado).length);

  // Pagos de todos los usuarios
  bandejaPagos = signal<BandejaPagos | null>(null);
  descargando = signal<number | null>(null);

  // Libro de reclamaciones
  reclamos = signal<ReclamoAdmin[]>([]);
  reclamoAbierto = signal<ReclamoAdmin | null>(null);
  respuesta = '';
  errorReclamo = signal('');
  mensajeReclamo = signal('');
  pendientes = computed(() => this.reclamos().filter(r => r.estado !== 'RESUELTO').length);

  // Planes: nombre, precio y límite de herederos
  planes = signal<PlanAdmin[]>([]);
  mostrarPlan = signal(false);
  editandoPlan: PlanAdmin | null = null;
  formPlan: DatosPlan = { nombre: '', descripcion: '', precio: 0, limiteHerederos: null };
  ilimitado = false;
  errorPlan = signal('');

  constructor(
    private adminService: AdminService,
    private auth: AuthService,
    private documentoService: DocumentoService,
    private activoService: ActivoService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.cargarRequisitos();
    this.cargarPlanes();
    this.cargarPagos();
    this.cargarReclamos();
    this.cargarReportes();
    this.cargarObjeciones();
    this.cargarAlertas();
    this.activoService.getTipos().subscribe(data => this.tiposActivo.set(data));
  }

  cargar(): void {
    this.adminService.getUsuarios().subscribe({
      next: lista => {
        this.usuarios.set(lista);
        this.cargado.set(true);
      },
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo cargar la lista')
    });

    this.adminService.getAuditoria().subscribe({
      next: lista => this.auditoria.set(lista),
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo cargar la auditoría')
    });
  }

  // ---- Monitoreo ----
  cargarAlertas(): void {
    this.adminService.getAlertas().subscribe(lista => this.alertas.set(lista));
    this.adminService.getProcesosEnEspera().subscribe(lista => this.procesosEspera.set(lista));
  }

  ejecutarMonitoreo(): void {
    this.error.set('');
    this.mensajeMonitoreo.set('');
    this.ejecutando.set(true);

    this.adminService.ejecutarMonitoreo().subscribe({
      next: r => {
        this.ejecutando.set(false);
        this.resumen.set(r);
        this.cargarAlertas();
        this.cargar(); // también se actualiza la auditoría
      },
      error: err => {
        this.ejecutando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo ejecutar el monitoreo');
      }
    });
  }

  simular(): void {
    if (!this.idDemo) return;
    this.error.set('');
    this.mensajeMonitoreo.set('');
    this.simulando.set(true);
    this.adminService.simularInactividad(this.idDemo).subscribe({
      next: r => {
        this.simulando.set(false);
        this.mensajeMonitoreo.set(r.mensaje);
        this.cargarAlertas();
        this.cargar();
      },
      error: err => {
        this.simulando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo simular la inactividad');
      }
    });
  }

  // Demo de la membresía mensual: cada pulsación adelanta una etapa (vence pronto, vencida, fin de la gracia)
  adelantarMembresia(): void {
    if (!this.idDemo) return;
    this.error.set('');
    this.mensajeMonitoreo.set('');
    this.adminService.adelantarMembresia(this.idDemo).subscribe({
      next: r => { this.mensajeMonitoreo.set(r.mensaje); this.cargar(); },
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo adelantar la membresía')
    });
  }

  adelantarAlerta(a: AlertaInactividad): void {
    this.error.set('');
    this.adminService.adelantarAlerta(a.id).subscribe({
      next: r => {
        this.mensajeMonitoreo.set(r.mensaje);
        this.cargarAlertas();
      },
      error: err => {
        this.error.set(err.error?.mensaje ?? 'No se pudo adelantar la alerta');
        this.cargarAlertas(); // la lista pudo quedar vieja (por ejemplo, el propietario ya confirmó)
      }
    });
  }

  // Solo para pruebas y la demostración: termina ya la espera final; después se ejecuta el monitoreo para liberar
  adelantarEspera(p: ProcesoEnEspera): void {
    this.error.set('');
    this.adminService.adelantarEspera(p.id).subscribe({
      next: r => {
        this.mensajeMonitoreo.set(r.mensaje);
        this.cargarAlertas();
      },
      error: err => {
        this.error.set(err.error?.mensaje ?? 'No se pudo adelantar la espera');
        this.cargarAlertas();
      }
    });
  }

  // Marca o desmarca un tipo de activo en el formulario del requisito
  alternarTipo(id: number): void {
    const t = this.formRequisito.tipos;
    this.formRequisito.tipos = t.includes(id) ? t.filter(x => x !== id) : [...t, id];
  }

  // "Cuenta bancaria, Tarjeta de crédito" o "Todos los activos"
  nombresTipos(ids: number[]): string {
    if (ids.length === 0) return 'Todos los activos';
    return this.tiposActivo().filter(t => ids.includes(t.id)).map(t => t.nombre).join(', ');
  }

  cargarRequisitos(): void {
    this.documentoService.getRequisitos().subscribe(lista => this.requisitos.set(lista));
  }

  nuevoRequisito(): void {
    this.editandoRequisito = null;
    this.formRequisito = { nombre: '', descripcion: '', obligatorio: false, tipos: [] };
    this.errorRequisito.set('');
    this.mostrarRequisito.set(true);
  }

  editarRequisito(r: Requisito): void {
    this.editandoRequisito = r;
    this.formRequisito = { nombre: r.nombre, descripcion: r.descripcion ?? '', obligatorio: r.obligatorio, tipos: [...r.tipos] };
    this.errorRequisito.set('');
    this.mostrarRequisito.set(true);
  }

  guardarRequisito(): void {
    this.errorRequisito.set('');
    const actual = this.editandoRequisito;

    const peticion: Observable<unknown> = actual
      ? this.documentoService.editarRequisito(actual.id, this.formRequisito, actual.estado)
      : this.documentoService.crearRequisito(this.formRequisito);

    peticion.subscribe({
      next: () => {
        this.cargarRequisitos();
        this.mostrarRequisito.set(false);
      },
      error: err => this.errorRequisito.set(err.error?.mensaje ?? 'No se pudo guardar el requisito')
    });
  }

  // Activa o desactiva un requisito (uno inactivo deja de aparecer en los checklists)
  alternarRequisito(r: Requisito): void {
    const nuevo = r.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
    this.documentoService.editarRequisito(r.id, { nombre: r.nombre, descripcion: r.descripcion ?? '', obligatorio: r.obligatorio, tipos: r.tipos }, nuevo)
      .subscribe({
        next: () => this.cargarRequisitos(),
        error: err => this.error.set(err.error?.mensaje ?? 'No se pudo actualizar el requisito')
      });
  }

  // ---- Planes ----
  cargarPlanes(): void {
    this.adminService.getPlanes().subscribe(lista => this.planes.set(lista));
  }

  nuevoPlan(): void {
    this.editandoPlan = null;
    this.formPlan = { nombre: '', descripcion: '', precio: 9.9, limiteHerederos: 2 };
    this.ilimitado = false;
    this.errorPlan.set('');
    this.mostrarPlan.set(true);
  }

  editarPlan(p: PlanAdmin): void {
    this.editandoPlan = p;
    this.formPlan = { nombre: p.nombre, descripcion: p.descripcion ?? '', precio: p.precio, limiteHerederos: p.limiteHerederos ?? 1 };
    this.ilimitado = p.limiteHerederos === null;
    this.errorPlan.set('');
    this.mostrarPlan.set(true);
  }

  guardarPlan(): void {
    this.errorPlan.set('');
    const datos: DatosPlan = { ...this.formPlan, limiteHerederos: this.ilimitado ? null : this.formPlan.limiteHerederos };
    const actual = this.editandoPlan;
    const peticion: Observable<unknown> = actual
      ? this.adminService.editarPlan(actual.id, datos)
      : this.adminService.crearPlan(datos);

    peticion.subscribe({
      next: () => {
        this.cargarPlanes();
        this.cargar(); // la auditoría registra el cambio
        this.mostrarPlan.set(false);
      },
      error: err => this.errorPlan.set(err.error?.mensaje ?? 'No se pudo guardar el plan')
    });
  }

  alternarPlan(p: PlanAdmin): void {
    this.error.set('');
    this.adminService.cambiarEstadoPlan(p.id, p.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO').subscribe({
      next: () => {
        this.cargarPlanes();
        this.cargar();
      },
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo cambiar el estado del plan')
    });
  }

  // ---- Pagos ----
  cargarPagos(): void {
    this.adminService.getPagos().subscribe(b => this.bandejaPagos.set(b));
  }

  // La ruta pide sesión: se descarga con la petición y no con un enlace directo
  descargar(numeroPedido: number, comprobante: string): void {
    this.descargando.set(numeroPedido);
    this.adminService.descargarComprobante(numeroPedido).subscribe({
      next: blob => {
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(blob);
        enlace.download = `${comprobante.startsWith('F') ? 'Factura' : 'Boleta'}_${comprobante}.pdf`;
        enlace.click();
        URL.revokeObjectURL(enlace.href);
        this.descargando.set(null);
      },
      error: () => {
        this.error.set('No se pudo descargar el comprobante');
        this.descargando.set(null);
      }
    });
  }

  // ---- Libro de reclamaciones ----
  cargarReclamos(): void {
    this.adminService.getReclamos().subscribe(lista => this.reclamos.set(lista));
  }

  // true si venció el plazo de respuesta y sigue sin resolverse
  vencido(r: ReclamoAdmin): boolean {
    return r.estado !== 'RESUELTO' && new Date(r.fechaLimite) < new Date();
  }

  abrirReclamo(r: ReclamoAdmin): void {
    this.reclamoAbierto.set(r);
    this.respuesta = '';
    this.errorReclamo.set('');
    this.mensajeReclamo.set('');
  }

  atender(r: ReclamoAdmin): void {
    this.adminService.atenderReclamo(r.id).subscribe({
      next: () => {
        this.reclamoAbierto.set({ ...r, estado: 'EN_PROCESO' });
        this.cargarReclamos();
      },
      error: err => this.errorReclamo.set(err.error?.mensaje ?? 'No se pudo actualizar el reclamo')
    });
  }

  responder(r: ReclamoAdmin): void {
    this.errorReclamo.set('');
    this.adminService.responderReclamo(r.id, this.respuesta).subscribe({
      next: res => {
        this.mensajeReclamo.set(res.mensaje);
        this.reclamoAbierto.set({ ...r, estado: 'RESUELTO', respuesta: this.respuesta, fechaRespuesta: new Date().toISOString() });
        this.cargarReclamos();
        this.cargar();
      },
      error: err => this.errorReclamo.set(err.error?.mensaje ?? 'No se pudo enviar la respuesta')
    });
  }

  // ---- Objeciones ----
  cargarObjeciones(): void {
    this.adminService.getObjeciones().subscribe(lista => this.objeciones.set(lista));
  }

  // Se puede decidir mientras la objeción siga abierta y su proceso no haya terminado
  pendienteDecision(o: ObjecionAdmin): boolean {
    return o.estado === 'ABIERTA' && !o.procesoCerrado;
  }

  abrirObjecion(o: ObjecionAdmin): void {
    this.objecionAbierta.set(o);
    this.notaObjecion = '';
    this.confirmandoCancelar.set(false);
    this.errorObjecion.set('');
    this.mensajeObjecion.set('');
  }

  decidirObjecion(o: ObjecionAdmin, decision: 'DESESTIMAR' | 'CANCELAR_PROCESO'): void {
    // Cancelar no tiene vuelta atrás: primero se pide confirmar dentro de la misma ventana
    if (decision === 'CANCELAR_PROCESO' && !this.confirmandoCancelar()) {
      this.confirmandoCancelar.set(true);
      return;
    }
    this.confirmandoCancelar.set(false);
    this.errorObjecion.set('');
    this.adminService.resolverObjecion(o.id, decision, this.notaObjecion.trim()).subscribe({
      next: r => {
        this.mensajeObjecion.set(r.mensaje);
        this.objecionAbierta.set({ ...o, estado: 'RESUELTA', procesoCerrado: decision === 'CANCELAR_PROCESO', resolucion: this.notaObjecion.trim() });
        this.cargarObjeciones();
        this.cargarAlertas(); // la espera final pudo cambiar
        this.cargar();        // la auditoría registra la decisión
      },
      error: err => {
        this.errorObjecion.set(err.error?.mensaje ?? 'No se pudo resolver la objeción');
        this.cargarObjeciones();
      }
    });
  }

  // ---- Reportes de fallecimiento ----
  cargarReportes(): void {
    this.adminService.getFallecimientos().subscribe(lista => this.reportes.set(lista));
  }

  // Si el titular entró después del reporte, está vivo: el reporte debería rechazarse
  entroDespues(r: ReporteFallecimiento): boolean {
    return !!r.ultimoAcceso && new Date(r.ultimoAcceso) > new Date(r.fechaReporte);
  }

  abrirReporte(r: ReporteFallecimiento): void {
    this.reporteAbierto.set(r);
    this.motivoRechazo = this.entroDespues(r) ? 'El titular inició sesión después del reporte: sigue activo.' : '';
    this.errorReporte.set('');
    this.mensajeReporte.set('');
  }

  private trasRevisar(mensaje: string): void {
    this.mensajeReporte.set(mensaje);
    this.cargarReportes();
    this.cargarObjeciones();
    this.cargar();
    const actual = this.reporteAbierto();
    if (actual) this.reporteAbierto.set({ ...actual, estado: mensaje.startsWith('Reporte aprobado') ? 'APROBADO' : 'RECHAZADO' });
  }

  aprobarReporte(r: ReporteFallecimiento): void {
    this.errorReporte.set('');
    this.adminService.aprobarFallecimiento(r.id).subscribe({
      next: res => this.trasRevisar(res.mensaje),
      error: err => this.errorReporte.set(err.error?.mensaje ?? 'No se pudo aprobar el reporte')
    });
  }

  rechazarReporte(r: ReporteFallecimiento): void {
    this.errorReporte.set('');
    this.adminService.rechazarFallecimiento(r.id, this.motivoRechazo).subscribe({
      next: res => this.trasRevisar(res.mensaje),
      error: err => this.errorReporte.set(err.error?.mensaje ?? 'No se pudo rechazar el reporte')
    });
  }

  esPropio(u: UsuarioAdmin): boolean {
    return u.id === this.auth.usuario()?.id;
  }

  alternar(u: UsuarioAdmin): void {
    this.error.set('');
    const nuevo = u.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';

    this.adminService.cambiarEstado(u.id, nuevo).subscribe({
      next: () => this.cargar(),
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo actualizar el usuario')
    });
  }
}
