// Datos del usuario que inició sesión y respuesta del login.
export interface UsuarioSesion {
    id: number;
    nombres: string;
    apellidos: string;
    correo: string;
    rol: string;
}

export interface Sesion {
    token: string;
    usuario: UsuarioSesion;
}

export interface NuevoUsuario {
    nombres: string;
    apellidos: string;
    dni: string;
    correo: string;
    telefono: string;
    password: string;
}

// Respuesta del primer paso del registro: se envió un código al correo
export interface RegistroPendiente {
    mensaje: string;
    correo: string;
}

// Alerta de inactividad enviada a un propietario
export interface AlertaInactividad {
    id: number;
    usuario: string;
    correo: string;
    diasInactividad: number;
    fechaAlerta: string;
    fechaLimite: string;
    estado: string; // ENVIADA | RESUELTA | VENCIDA
}

// Proceso de liberación en la espera final (Administración → Monitoreo)
export interface ProcesoEnEspera {
    id: number;
    usuario: string;
    correo: string;
    fechaEspera: string;
    diasEspera: number;
    liberaDesde: string;
    confirmaron: number;
    objetado: boolean;
}

export interface ResumenMonitoreo {
    revisados: number;
    alertas: number;
    iniciados: number;
    liberados: number;
    membresias: number; // avisos de vencimiento y pasos al plan Básico
}

export interface UsuarioAdmin {
    id: number;
    nombres: string;
    apellidos: string;
    correo: string;
    dni: string;
    rol: string;
    estado: string;
    fechaRegistro: string;
    ipRegistro: string | null;
    ultimoAcceso: string | null;
    activos: number;
}

export interface RegistroAuditoria {
    id: number;
    fecha: string;
    accion: string;
    entidad: string | null;
    descripcion: string | null;
    ipOrigen: string | null;
    usuario: string;
}

// Pago visto por el administrador (todos los usuarios)
export interface PagoAdmin {
    numeroPedido: number;
    fecha: string;
    monto: number;
    estado: string;
    codigoAccion: string | null;
    descripcionAccion: string | null;
    tarjeta: string | null;
    tipoComprobante: string;
    comprobante: string | null; // B001-00000001
    plan: string;
    usuario: string;
    correo: string;
}

export interface BandejaPagos {
    pagos: PagoAdmin[];
    totalAprobado: number;
}

// Hoja del libro de reclamaciones vista por el administrador
export interface ReclamoAdmin {
    id: number;
    codigo: string;
    tipo: 'RECLAMO' | 'QUEJA';
    nombres: string;
    apellidos: string;
    tipoDocumento: string;
    documento: string;
    correo: string;
    telefono: string | null;
    direccion: string;
    monto: number | null;
    detalle: string;
    pedido: string;
    estado: 'REGISTRADO' | 'EN_PROCESO' | 'RESUELTO';
    respuesta: string | null;
    fechaRegistro: string;
    fechaRespuesta: string | null;
    fechaLimite: string; // 15 días hábiles después del registro
}

// Reporte de fallecimiento visto por el administrador
export interface ReporteFallecimiento {
    id: number;
    estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
    fechaReporte: string;
    fechaFallecimiento: string;
    documento: string; // N.° del acta o certificado de defunción
    observacion: string | null;
    fechaRevision: string | null;
    heredero: string;
    correoHeredero: string;
    parentesco: string;
    idTitular: number;
    titular: string;
    dniTitular: string;
    ultimoAcceso: string | null; // si el titular entró después del reporte, sigue vivo
    tieneRegla: boolean;
    idProceso: number | null;
}

export interface ObjecionAdmin {
    id: number;
    idProceso: number;
    estadoProceso: string;
    procesoCerrado: boolean;
    autor: string;
    correoAutor: string | null;
    parentesco: string | null;
    titular: string;
    correoTitular: string;
    motivo: string;
    estado: string;
    fecha: string;
    fechaResolucion: string | null;
    ultimoAcceso: string | null;
    fallecimientoAprobado: boolean;
    resolucion: string | null;
}
