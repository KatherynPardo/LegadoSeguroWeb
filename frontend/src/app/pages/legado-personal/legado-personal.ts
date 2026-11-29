import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LegadoService } from '../../services/legado.service';
import { BeneficiarioService } from '../../services/beneficiario.service';
import { Beneficiario } from '../../models/beneficiario.model';
import { CajaCifrada, MensajePostumo } from '../../models/legado.model';
import { cerrarCaja, ParteGenerada } from '../../core/llave';
import { Modal } from '../../components/modal/modal';

const SEGUNDOS_MAXIMOS = 90; // duración máxima del audio

// "Mensajes y llave": mensajes póstumos (M8) y cajas cifradas con llave compartida entre herederos (M7)
@Component({
  selector: 'app-legado-personal',
  imports: [DatePipe, FormsModule, Modal],
  templateUrl: './legado-personal.html',
  styleUrl: './legado-personal.css'
})
export class LegadoPersonal implements OnInit, OnDestroy {
  herederos = signal<Beneficiario[]>([]);
  error = signal('');
  mensajeOk = signal('');

  // ---- M8 · Mensajes póstumos ----
  mensajes = signal<MensajePostumo[]>([]);
  tipo: 'TEXTO' | 'AUDIO' = 'TEXTO';
  titulo = '';
  carta = '';
  para: number | null = null;
  audio = signal(''); // data URL del audio grabado
  grabando = signal(false);
  segundos = signal(0);
  guardando = signal(false);
  abierto = signal<{ tipo: string; titulo: string; contenido: string } | null>(null);
  private grabadora: MediaRecorder | null = null;
  private reloj: ReturnType<typeof setInterval> | null = null;

  // ---- M7 · Llave compartida ----
  cajas = signal<CajaCifrada[]>([]);
  tituloCaja = '';
  secreto = '';
  elegidos: number[] = [];
  minimo = 2;
  cerrando = signal(false);
  partes = signal<{ heredero: string; codigo: string }[] | null>(null); // se muestran una sola vez
  tituloPartes = '';

  constructor(private legado: LegadoService, private beneficiarios: BeneficiarioService) {}

  ngOnInit(): void {
    this.beneficiarios.getBeneficiarios().subscribe(lista => this.herederos.set(lista));
    this.cargar();
  }

  ngOnDestroy(): void {
    this.detenerGrabacion();
  }

  cargar(): void {
    this.legado.getMensajes().subscribe(lista => this.mensajes.set(lista));
    this.legado.getCajas().subscribe(lista => this.cajas.set(lista));
  }

  private avisar(ok: string, err = ''): void {
    this.mensajeOk.set(ok);
    this.error.set(err);
  }

  // ---------- Mensajes ----------

  async grabar(): Promise<void> {
    this.avisar('');
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) ?? '';
      const grabadora = new MediaRecorder(flujo, { mimeType: tipo || undefined, audioBitsPerSecond: 32000 });
      const trozos: Blob[] = [];
      grabadora.ondataavailable = e => trozos.push(e.data);
      grabadora.onstop = () => {
        flujo.getTracks().forEach(t => t.stop());
        const lector = new FileReader();
        lector.onload = () => this.audio.set(String(lector.result));
        lector.readAsDataURL(new Blob(trozos, { type: grabadora.mimeType }));
      };
      this.grabadora = grabadora;
      this.audio.set('');
      this.segundos.set(0);
      grabadora.start();
      this.grabando.set(true);
      this.reloj = setInterval(() => {
        this.segundos.update(s => s + 1);
        if (this.segundos() >= SEGUNDOS_MAXIMOS) this.detenerGrabacion();
      }, 1000);
    } catch {
      this.avisar('', 'No se pudo usar el micrófono. Revisa el permiso del navegador.');
    }
  }

  detenerGrabacion(): void {
    if (this.reloj) clearInterval(this.reloj);
    this.reloj = null;
    if (this.grabadora && this.grabadora.state !== 'inactive') this.grabadora.stop();
    this.grabadora = null;
    this.grabando.set(false);
  }

  puedeGuardarMensaje(): boolean {
    if (this.titulo.trim().length < 3 || this.guardando()) return false;
    return this.tipo === 'TEXTO' ? this.carta.trim().length >= 10 : !!this.audio();
  }

  guardarMensaje(): void {
    this.avisar('');
    this.guardando.set(true);
    const contenido = this.tipo === 'TEXTO' ? this.carta : this.audio();
    this.legado.crearMensaje({ tipo: this.tipo, titulo: this.titulo, contenido, idBeneficiario: this.para }).subscribe({
      next: r => {
        this.guardando.set(false);
        this.titulo = '';
        this.carta = '';
        this.audio.set('');
        this.avisar(r.mensaje);
        this.cargar();
      },
      error: err => {
        this.guardando.set(false);
        this.avisar('', err.error?.mensaje ?? 'No se pudo guardar el mensaje');
      }
    });
  }

  abrirMensaje(m: MensajePostumo): void {
    this.legado.verMensaje(m.id).subscribe({
      next: d => this.abierto.set(d),
      error: err => this.avisar('', err.error?.mensaje ?? 'No se pudo abrir el mensaje')
    });
  }

  eliminarMensaje(m: MensajePostumo): void {
    if (!confirm(`¿Eliminar el mensaje "${m.titulo}"? No se puede deshacer.`)) return;
    this.legado.eliminarMensaje(m.id).subscribe({
      next: r => {
        this.avisar(r.mensaje);
        this.cargar();
      },
      error: err => this.avisar('', err.error?.mensaje ?? 'No se pudo eliminar')
    });
  }

  // ---------- Llave compartida ----------

  alternarHeredero(id: number): void {
    this.elegidos = this.elegidos.includes(id) ? this.elegidos.filter(x => x !== id) : [...this.elegidos, id];
    this.minimo = Math.min(Math.max(this.minimo, 2), Math.max(this.elegidos.length, 2));
  }

  opcionesMinimo(): number[] {
    return Array.from({ length: Math.max(this.elegidos.length - 1, 0) }, (_, i) => i + 2);
  }

  puedeCerrar(): boolean {
    return this.tituloCaja.trim().length >= 3 && this.secreto.trim().length > 0 && this.elegidos.length >= 2
      && this.minimo >= 2 && this.minimo <= this.elegidos.length && !this.cerrando();
  }

  // Cifra en este navegador, reparte la llave y envía al servidor solo el texto cifrado y las huellas
  async cerrar(): Promise<void> {
    this.avisar('');
    this.cerrando.set(true);
    try {
      const caja = await cerrarCaja(this.secreto, this.elegidos.length, this.minimo);
      const reparto = this.elegidos.map((id, i) => ({ idBeneficiario: id, parte: caja.partes[i] as ParteGenerada }));
      this.legado.crearCaja({
        titulo: this.tituloCaja, contenido: caja.contenido, iv: caja.iv, minimo: this.minimo,
        partes: reparto.map(r => ({ idBeneficiario: r.idBeneficiario, huella: r.parte.huella }))
      }).subscribe({
        next: () => {
          this.cerrando.set(false);
          this.tituloPartes = this.tituloCaja;
          this.partes.set(reparto.map(r => ({ heredero: this.nombre(r.idBeneficiario), codigo: r.parte.codigo })));
          this.secreto = '';
          this.tituloCaja = '';
          this.elegidos = [];
          this.cargar();
        },
        error: err => {
          this.cerrando.set(false);
          this.avisar('', err.error?.mensaje ?? 'No se pudo guardar la caja');
        }
      });
    } catch {
      this.cerrando.set(false);
      this.avisar('', 'Tu navegador no pudo cifrar la caja');
    }
  }

  nombre(id: number): string {
    const h = this.herederos().find(x => x.id === id);
    return h ? `${h.nombres} ${h.apellidos}` : '';
  }

  imprimirPartes(): void {
    window.print();
  }

  cerrarPartes(): void {
    if (!confirm('¿Ya imprimiste o copiaste las partes? No se volverán a mostrar y sin ellas la caja no se puede abrir.')) return;
    this.partes.set(null);
  }

  eliminarCaja(c: CajaCifrada): void {
    if (!confirm(`¿Eliminar la caja "${c.titulo}"? Las partes que entregaste dejarán de servir.`)) return;
    this.legado.eliminarCaja(c.id).subscribe({
      next: r => {
        this.avisar(r.mensaje);
        this.cargar();
      },
      error: err => this.avisar('', err.error?.mensaje ?? 'No se pudo eliminar')
    });
  }
}
