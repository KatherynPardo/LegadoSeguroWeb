import { Component, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortalService } from '../../services/portal.service';
import { ChecklistHeredero, DatosReporte, DocumentoChecklist, Solicitud as DatosSolicitud } from '../../models/documento.model';
import { Solicitud } from '../../components/solicitud/solicitud';
import { Logo } from '../../components/logo/logo';
import { Avisos } from '../../components/avisos/avisos';

@Component({
  selector: 'app-portal',
  imports: [FormsModule, RouterLink, DatePipe, Logo, Solicitud, Avisos],
  templateUrl: './portal.html',
  styleUrl: './portal.css'
})
export class Portal implements OnInit {
  // Ingreso: paso 1 = correo, paso 2 = código
  paso = signal(1);
  correo = '';
  codigo = '';
  aviso = signal('');
  error = signal('');
  cargando = signal(false);

  // Solicitudes de liberación y checklist (cuando ya ingresó)
  solicitudes = signal<DatosSolicitud[]>([]);
  listas = signal<ChecklistHeredero[]>([]);
  cargado = signal(false);
  avisando = signal(false);

  constructor(protected portal: PortalService) {}

  ngOnInit(): void {
    if (this.portal.ingresado()) this.cargarTodo();
  }

  // ---- Ingreso ----
  pedirCodigo(): void {
    this.error.set('');
    this.cargando.set(true);

    this.portal.pedirCodigo(this.correo.trim().toLowerCase()).subscribe({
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

    this.portal.entrar(this.correo.trim().toLowerCase(), this.codigo).subscribe({
      next: () => {
        this.cargando.set(false);
        this.cargarTodo();
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo ingresar');
      }
    });
  }

  // ---- Solicitudes y checklist ----
  cargarTodo(): void {
    this.cargarSolicitudes();
    this.cargarChecklist();
  }

  cargarSolicitudes(): void {
    this.portal.getSolicitudes().subscribe(data => this.solicitudes.set(data));
  }

  cargarChecklist(): void {
    this.portal.getChecklist().subscribe(data => {
      this.listas.set(data);
      this.cargado.set(true);
    });
  }

  entregados(lista: ChecklistHeredero): number {
    return lista.documentos.filter(d => d.estado === 'ENTREGADO').length;
  }

  porcentaje(lista: ChecklistHeredero): number {
    return lista.documentos.length === 0 ? 0 : Math.round((this.entregados(lista) / lista.documentos.length) * 100);
  }

  // Se puede avisar cuando todos los obligatorios están marcados (o, si no hay obligatorios, todos)
  puedeAvisar(lista: ChecklistHeredero): boolean {
    const obligatorios = lista.documentos.filter(d => d.obligatorio);
    const exigidos = obligatorios.length > 0 ? obligatorios : lista.documentos;
    return exigidos.length > 0 && exigidos.every(d => d.estado === 'ENTREGADO');
  }

  avisar(lista: ChecklistHeredero): void {
    this.error.set('');
    this.avisando.set(true);
    this.portal.avisarListos(lista.idBeneficiario).subscribe({
      next: () => {
        this.avisando.set(false);
        this.cargarChecklist();
      },
      error: err => {
        this.avisando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo enviar el aviso');
      }
    });
  }

  // ---- Reporte de fallecimiento ----
  reportando = signal<number | null>(null); // idBeneficiario con el formulario abierto
  reporte: DatosReporte = { fechaFallecimiento: '', documento: '', declaracion: false };
  hoy = new Date().toISOString().slice(0, 10);
  errorReporte = signal('');
  mensajeReporte = signal('');
  enviandoReporte = signal(false);

  abrirReporte(lista: ChecklistHeredero): void {
    this.reporte = { fechaFallecimiento: '', documento: '', declaracion: false };
    this.errorReporte.set('');
    this.mensajeReporte.set('');
    this.reportando.set(lista.idBeneficiario);
  }

  enviarReporte(lista: ChecklistHeredero): void {
    this.errorReporte.set('');
    this.enviandoReporte.set(true);
    this.portal.reportarFallecimiento(lista.idBeneficiario, this.reporte).subscribe({
      next: r => {
        this.enviandoReporte.set(false);
        this.reportando.set(null);
        this.mensajeReporte.set(r.mensaje);
        this.cargarChecklist();
      },
      error: err => {
        this.enviandoReporte.set(false);
        this.errorReporte.set(err.error?.mensaje ?? 'No se pudo enviar el reporte');
      }
    });
  }

  alternar(lista: ChecklistHeredero, doc: DocumentoChecklist): void {
    const nuevo = doc.estado !== 'ENTREGADO';
    this.portal.marcar(lista.idBeneficiario, doc.id, nuevo).subscribe({
      next: () => this.cargarChecklist(),
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo guardar')
    });
  }
}
