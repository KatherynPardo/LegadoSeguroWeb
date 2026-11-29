// Portal del validador externo (/validador): sesión propia y validaciones que le tocan

export interface SesionValidador {
    token: string;
    validador: { correo: string; nombres: string };
}

export interface EntregaPorValidar {
    activo: string;
    tipo: string;
    banco: string | null;
    estado: string; // 'PENDIENTE_VALIDADOR' | 'AUTORIZADA' | 'RECHAZADA'
    heredero: string;
    parentesco: string;
    dniValidado: boolean;
    selfie: boolean;
}

export interface Validacion {
    id: number;
    resultado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
    fecha: string | null;
    observacion: string | null;
    titular: string;
    dniTitular: string;
    idProceso: number;
    motivo: string;
    fechaInicio: string;
    fechaLiberacion: string | null;
    fechaFallecimiento: string | null;
    actaDefuncion: string | null;
    entregas: EntregaPorValidar[];
}
