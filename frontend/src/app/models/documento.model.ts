import { CajaEntregada, MensajeEntregado } from './legado.model';

// ---- Administrador: catálogo de requisitos ----
export interface Requisito {
    id: number;
    nombre: string;
    descripcion: string | null;
    obligatorio: boolean;
    estado: string;
    tipos: number[];
}

export interface DatosRequisito {
    nombre: string;
    descripcion: string;
    obligatorio: boolean;
    tipos: number[]; // tipos de activo a los que aplica (vacío = todos)
}

// ---- Propietario: documentos de un heredero ----
export interface DocumentoDeHeredero {
    id: number; // id del requisito
    nombre: string;
    descripcion: string | null;
    obligatorio: boolean;
    estado: string;
    ubicacion: string | null;
    aplicaA: string[]; // activos que motivan este documento (vacío = aplica a todos)
}

// ---- Heredero: su checklist en el portal ----
export interface DocumentoChecklist {
    id: number;
    nombre: string;
    descripcion: string | null;
    obligatorio: boolean;
    estado: string; // 'PENDIENTE' | 'ENTREGADO'
    ubicacion: string | null;
    aplicaA: string[];
}

export interface ChecklistHeredero {
    idBeneficiario: number;
    heredero: string;
    benefactor: string;
    avisoEnviado: string | null; // fecha en que el heredero avisó que ya tiene todo
    documentos: DocumentoChecklist[];
    fallecimiento: EstadoReporte;
}

// Reporte de fallecimiento del titular que hizo este heredero
export interface EstadoReporte {
    ultimo: { estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO'; fecha: string; observacion: string | null } | null;
    puedeReportar: boolean; // no hay un reporte en revisión ni un proceso en curso
}

export interface DatosReporte {
    fechaFallecimiento: string; // AAAA-MM-DD
    documento: string;          // número del acta o certificado de defunción
    declaracion: boolean;
}

// Solicitud de liberación que ve el heredero (pantalla del Figma 06)
export interface EntregaHeredero {
    activo: string;
    tipo: string;
    estado: string; // 'AUTORIZADA' | 'PENDIENTE_VALIDADOR' | 'RECHAZADA'
    detalle: string | null;
    indicaciones: string | null;
}

export interface Solicitud {
    idProceso: number;
    idBeneficiario: number;
    estado: string;
    fechaFin: string | null;
    benefactor: string | null; // null mientras el heredero no valide su DNI
    minConfirmaciones: number;
    confirmaron: number;
    diasEspera: number;
    dniValidado: boolean;
    selfieTomada: boolean;
    confirmado: boolean;
    objetado: boolean;
    activos: number;
    entregas: EntregaHeredero[];
    mensajes: MensajeEntregado[]; // mensajes póstumos (solo con el legado liberado)
    cajas: CajaEntregada[];       // cajas con llave compartida (solo con el legado liberado)
}

export interface SesionPortal {
    token: string;
    heredero: { correo: string; nombres: string };
}
