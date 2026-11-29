import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PortalService } from '../../services/portal.service';
import { RostroService } from '../../services/rostro.service';
import { Solicitud as DatosSolicitud } from '../../models/documento.model';
import { CajaEntregada } from '../../models/legado.model';
import { abrirCaja } from '../../core/llave';
import { Modal } from '../modal/modal';

// Solicitud de liberación que ve el heredero (Figma 06): tres verificaciones y la decisión final.
@Component({
  selector: 'app-solicitud',
  imports: [FormsModule, Modal],
  templateUrl: './solicitud.html',
  styleUrl: './solicitud.css'
})
export class Solicitud {
  solicitud = input.required<DatosSolicitud>();
  cambio = output<void>(); // avisa a la pantalla que debe volver a pedir los datos

  dni = '';
  dniEnmascarado = signal('');
  nombre = signal('');
  vistaPrevia = signal('');
  acepta = signal(false); // consentimiento expreso para guardar la selfie (Ley 29733)
  error = signal('');
  cargando = signal(false);

  mostrarObjecion = signal(false);
  motivo = '';
  errorObjecion = signal('');

  constructor(private portal: PortalService, private rostro: RostroService) {}

  // Paso 2: comparar el DNI escrito con el que registró el propietario
  validarDni(): void {
    this.error.set('');
    this.cargando.set(true);

    this.portal.validarDni(this.solicitud(), this.dni).subscribe({
      next: r => {
        this.cargando.set(false);
        this.nombre.set(r.nombre);
        this.dniEnmascarado.set(r.dni);
        this.cambio.emit();
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo validar el DNI');
      }
    });
  }

  cambiarConsentimiento(evento: Event): void {
    this.acepta.set((evento.target as HTMLInputElement).checked);
  }

  // Paso 3: con el consentimiento marcado, la foto se reduce a un tamaño pequeño, se revisa que sea un rostro bien encuadrado y se envía
  async elegirFoto(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = ''; // así se puede volver a elegir el mismo archivo
    if (!archivo || !this.acepta()) return;

    this.error.set('');
    this.cargando.set(true);

    try {
      const lienzo = await this.reducir(archivo);
      const problema = await this.rostro.revisar(lienzo);
      if (problema) {
        this.cargando.set(false);
        this.error.set(problema);
        return;
      }

      const imagen = lienzo.toDataURL('image/jpeg', 0.7);
      this.vistaPrevia.set(imagen);
      this.portal.enviarSelfie(this.solicitud(), imagen, this.acepta()).subscribe({
        next: () => {
          this.cargando.set(false);
          this.cambio.emit();
        },
        error: err => {
          this.cargando.set(false);
          this.error.set(err.error?.mensaje ?? 'No se pudo enviar la foto');
        }
      });
    } catch {
      this.cargando.set(false);
      this.error.set('No se pudo leer la foto. Prueba con otra imagen.');
    }
  }

  // Si se equivocó, el heredero elimina su foto (y con ella su consentimiento) y vuelve a empezar el paso 3
  // Elimina la foto y retira el consentimiento. Si ya confirmó, su confirmación se anula: se le avisa antes.
  eliminarFoto(): void {
    if (this.solicitud().confirmado && !confirm(
      'Si retiras tu consentimiento, se elimina tu foto y tu confirmación queda anulada. ' +
      'Para seguir participando tendrás que tomar otra foto y confirmar de nuevo. ¿Continuar?'
    )) return;
    this.error.set('');
    this.cargando.set(true);

    this.portal.eliminarSelfie(this.solicitud()).subscribe({
      next: () => {
        this.cargando.set(false);
        this.vistaPrevia.set('');
        this.acepta.set(false);
        this.cambio.emit();
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo eliminar la foto');
      }
    });
  }

  // Dibuja la foto en un lienzo de máximo 480 píxeles (después se guarda como JPEG liviano)
  private async reducir(archivo: File): Promise<HTMLCanvasElement> {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, 480 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    return lienzo;
  }

  pasosCompletos(): boolean {
    return this.solicitud().dniValidado && this.solicitud().selfieTomada;
  }

  confirmar(): void {
    this.error.set('');
    this.cargando.set(true);

    this.portal.confirmarParticipacion(this.solicitud()).subscribe({
      next: () => {
        this.cargando.set(false);
        this.cambio.emit();
      },
      error: err => {
        this.cargando.set(false);
        this.error.set(err.error?.mensaje ?? 'No se pudo confirmar');
      }
    });
  }

  abrirObjecion(): void {
    this.motivo = '';
    this.errorObjecion.set('');
    this.mostrarObjecion.set(true);
  }

  enviarObjecion(): void {
    this.errorObjecion.set('');

    this.portal.presentarObjecion(this.solicitud(), this.motivo).subscribe({
      next: () => {
        this.mostrarObjecion.set(false);
        this.cambio.emit();
      },
      error: err => this.errorObjecion.set(err.error?.mensaje ?? 'No se pudo registrar la objeción')
    });
  }

  // ---- Cajas con llave compartida (M7) ----
  abiertas = signal<Record<number, string>>({});
  errorCaja = signal<Record<number, string>>({});
  private partes: Record<number, string[]> = {};

  indices(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  codigos(idCaja: number): string[] {
    return this.partes[idCaja] ?? [];
  }

  escribirParte(idCaja: number, i: number, valor: string): void {
    const lista = [...this.codigos(idCaja)];
    lista[i] = valor;
    this.partes[idCaja] = lista;
  }

  // Reconstruye la llave con las partes y descifra en este navegador: el servidor nunca ve las partes
  async abrir(c: CajaEntregada): Promise<void> {
    this.errorCaja.update(e => ({ ...e, [c.id]: '' }));
    try {
      const texto = await abrirCaja(c.contenido, c.iv, this.codigos(c.id), c.huellas, c.minimo);
      this.abiertas.update(a => ({ ...a, [c.id]: texto }));
    } catch (e) {
      this.errorCaja.update(x => ({ ...x, [c.id]: e instanceof Error ? e.message : 'No se pudo abrir la caja' }));
    }
  }

  // ¿Queda algún activo financiero esperando al validador externo?
  esperaValidador(): boolean {
    return this.solicitud().entregas.some(e => e.estado === 'PENDIENTE_VALIDADOR');
  }

  etiquetaEntrega(estado: string): string {
    if (estado === 'AUTORIZADA') return 'Autorizado';
    if (estado === 'RECHAZADA') return 'No aprobado por el validador';
    return 'En espera de aprobación del validador';
  }
}
