// M7 · Llave compartida. Todo ocurre en el navegador; el servidor nunca ve la llave ni las partes.
//
//   Cerrar la caja (propietario)                    Abrir la caja (k herederos juntos)
//   1. Llave AES-256 al azar (Web Crypto)           1. Cada uno escribe su parte
//   2. Cifra el secreto con AES-GCM                 2. Se comprueba la huella de cada parte
//   3. Parte la llave en N con Shamir (k de N)      3. Con k partes, Shamir reconstruye la llave
//   4. Al servidor: texto cifrado + huellas         4. AES-GCM descifra (y detecta cualquier alteración)
//
// Se usa la librería auditada shamir-secret-sharing: no se inventa criptografía. Se parte la LLAVE y no el
// secreto, como recomienda la propia librería (la llave es aleatoria; el texto, no).

import { combine, split } from 'shamir-secret-sharing';

const PREFIJO = 'LS1';

const aHex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const aBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const deBase64 = (texto: string) => Uint8Array.from(atob(texto), c => c.charCodeAt(0));

// Copia los bytes a un ArrayBuffer propio: así Web Crypto acepta lo que devuelve la librería de Shamir
const copia = (bytes: Uint8Array) => new Uint8Array(bytes);

async function huella(bytes: Uint8Array): Promise<string> {
  return aHex(new Uint8Array(await crypto.subtle.digest('SHA-256', copia(bytes))));
}

// "LS1-0a1b2c-3d4e5f-..." : la parte en hexadecimal, en grupos de 6 para dictarla o copiarla sin errores
function aCodigo(parte: Uint8Array): string {
  return [PREFIJO, ...(aHex(parte).match(/.{1,6}/g) ?? [])].join('-');
}

function deCodigo(codigo: string): Uint8Array {
  const limpio = codigo.trim().toUpperCase().replace(/^LS1/, '').replace(/[^0-9A-F]/g, '');
  if (limpio.length < 4 || limpio.length % 2 !== 0) throw new Error('Una de las partes está incompleta: revisa que esté copiada entera');
  return Uint8Array.from(limpio.match(/.{2}/g)!.map(h => parseInt(h, 16)));
}

export interface ParteGenerada {
  codigo: string; // lo que se entrega al heredero (una sola vez)
  huella: string; // lo único que guarda el servidor
}

// Cifra el secreto y reparte la llave en "total" partes; se necesitan "minimo" para abrirla
export async function cerrarCaja(secreto: string, total: number, minimo: number) {
  const llave = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, new TextEncoder().encode(secreto)));
  const bruta = new Uint8Array(await crypto.subtle.exportKey('raw', llave));

  const partes = await split(bruta, total, minimo);
  bruta.fill(0); // la llave completa no se guarda en ningún lado

  const generadas: ParteGenerada[] = [];
  for (const p of partes) generadas.push({ codigo: aCodigo(p), huella: await huella(p) });
  return { contenido: aBase64(cifrado), iv: aBase64(iv), partes: generadas };
}

// Abre la caja con las partes que escriben los herederos. "huellas" sirve para avisar qué parte está mal escrita.
export async function abrirCaja(contenido: string, iv: string, codigos: string[], huellas: string[], minimo: number): Promise<string> {
  const partes: Uint8Array[] = [];
  const vistas = new Set<string>();
  for (const [i, codigo] of codigos.entries()) {
    if (!codigo.trim()) continue;
    const parte = deCodigo(codigo);
    const h = await huella(parte);
    if (!huellas.includes(h)) throw new Error(`La parte ${i + 1} no corresponde a esta caja: revisa que esté bien escrita`);
    if (!vistas.has(h)) {
      vistas.add(h);
      partes.push(parte);
    }
  }
  if (partes.length < minimo) throw new Error(`Faltan partes: se necesitan ${minimo} distintas y hay ${partes.length}`);

  const bruta = await combine(partes);
  const llave = await crypto.subtle.importKey('raw', copia(bruta), { name: 'AES-GCM' }, false, ['decrypt']);
  try {
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(iv) }, llave, deBase64(contenido));
    return new TextDecoder().decode(claro);
  } catch {
    throw new Error('No se pudo abrir la caja con estas partes');
  } finally {
    bruta.fill(0);
  }
}
