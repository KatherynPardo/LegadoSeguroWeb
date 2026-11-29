// Perfil del usuario que inició sesión (mismas claves que devuelve /api/perfil).
export interface Perfil {
    id: number;
    nombres: string;
    apellidos: string;
    dni: string;
    correo: string;
    telefono: string | null;
}

// Datos editables del perfil (el DNI no se modifica)
export interface ActualizarPerfil {
    nombres: string;
    apellidos: string;
    correo: string;
    telefono: string;
}

export interface CambiarPassword {
    actual: string;
    nueva: string;
}

// Tarjeta de emergencia (M11): lo que se imprime para el heredero, sin datos sensibles
export interface TarjetaEmergencia {
    titular: string;
    herederos: { nombres: string; parentesco: string }[];
    portal: string; // dirección del portal del heredero
    qr: string;     // imagen del código QR (data URL)
}
