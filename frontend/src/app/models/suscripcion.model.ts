// Un plan (Gratuito, Premium...) tal como lo devuelve /api/suscripcion
export interface Plan {
    id: number;
    nombre: string;
    tipo: string;
    precio: number;
    descripcion: string | null;
    limiteHerederos: number | null; // null = sin límite
}

// Plan tal como lo ve el administrador (también los inactivos)
export interface PlanAdmin extends Plan {
    estado: 'ACTIVO' | 'INACTIVO';
    suscriptores: number; // usuarios que lo tienen hoy
}

// Lo que se envía al crear o editar un plan
export interface DatosPlan {
    nombre: string;
    descripcion: string;
    precio: number;
    limiteHerederos: number | null; // null = ilimitado
}

export interface Pago {
    fecha: string;
    monto: number;
    estado: string;
    plan: string;
    numeroPedido: number | null;
    comprobante: string | null; // serie y número, por ejemplo B001-00000001
}

// Empresa encontrada por su RUC
export interface EmpresaSunat {
    ruc: string;
    razonSocial: string;
    direccion: string;
    estado: string;
    condicion: string;
}

// Boleta (con el DNI del usuario) o factura (con RUC y razón social)
export interface DatosComprobante {
    tipo: 'BOLETA' | 'FACTURA';
    ruc?: string;
    razonSocial?: string;
}

// Escenarios del ambiente de pruebas de Niubiz: qué tarjeta y qué correo escribir para ver cada resultado
// Momento del mes de una membresía de pago (null en el plan Básico)
export interface Membresia {
    estado: 'VIGENTE' | 'POR_VENCER' | 'EN_GRACIA' | 'CANCELADA';
    vence: string;               // fin del mes pagado
    diasRestantes: number;
    graciaHasta: string | null;  // hasta cuándo conserva el plan si no renueva (null si la canceló)
    puedeRenovar: boolean;       // desde 7 días antes de vencer y durante la gracia
}

export interface Suscripcion {
    idPlanActual: number | null;
    desde: string | null;
    membresia: Membresia | null;
    terminada: { plan: string; vencio: string; estado: 'VENCIDA' | 'CANCELADA' } | null; // último plan de pago que terminó hace poco
    limiteHerederos: number | null;
    planes: Plan[];
    uso: { activos: number; beneficiarios: number };
    pagos: Pago[];
}

// Datos para armar el formulario de pago de Niubiz (respuesta de /api/suscripcion/pago/iniciar)
export interface PagoIniciado {
    sessionKey: string;
    merchantId: string;
    numeroPedido: number;
    monto: number;
    correo: string | null; // null en el ambiente de pruebas: el formulario lo pide
    pruebas: boolean;
    urlScript: string;
    urlRespuesta: string;
    urlVencido: string;
}

// Resultado de un pago al volver de Niubiz
export interface ResultadoPago {
    estado: string;
    numeroPedido: number;
    mensaje: string;
    plan: string;
    monto: number;
    respuestaNiubiz: { codigo: string; descripcion: string; categoria: string | null } | null;
    fecha: string;
    tarjeta: string | null;
    marca: string | null;
    codigoAutorizacion: string | null;
    comprobante: { tipo: string; numero: string } | null;
}

// Resumen de /api/reportes
export interface Reporte {
    totalActivos: number;
    sinHeredero: number;
    porTipo: { tipo: string; sensibilidad: string; cantidad: number }[];
    dinero: { moneda: string; total: number }[];
    herederos: { total: number; verificados: number };
    procesos: { estado: string; cantidad: number }[];
}
