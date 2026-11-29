// "Mensajes y llave": mensajes póstumos (M8) y cajas cifradas con llave compartida (M7)

export interface MensajePostumo {
    id: number;
    tipo: 'TEXTO' | 'AUDIO';
    titulo: string;
    fecha: string;
    idBeneficiario: number | null;
    para: string; // nombre del heredero o "Todos mis herederos"
}

export interface NuevoMensaje {
    tipo: 'TEXTO' | 'AUDIO';
    titulo: string;
    contenido: string; // la carta, o el audio como data URL
    idBeneficiario: number | null; // null = todos
}

export interface CajaCifrada {
    id: number;
    titulo: string;
    minimo: number;
    total: number;
    fecha: string;
    herederos: string[];
}

export interface NuevaCaja {
    titulo: string;
    contenido: string; // ya cifrado en el navegador (base64)
    iv: string;
    minimo: number;
    partes: { idBeneficiario: number; huella: string }[];
}

// Lo que recibe el heredero cuando se libera el legado
export interface MensajeEntregado {
    tipo: 'TEXTO' | 'AUDIO';
    titulo: string;
    fecha: string;
    contenido: string;
}

export interface CajaEntregada {
    id: number;
    titulo: string;
    contenido: string;
    iv: string;
    minimo: number;
    total: number;
    huellas: string[];
    herederos: string[];
}
