import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReglaService } from '../../services/regla.service';
import { DatosRegla, SugerenciaInactividad, Validador } from '../../models/regla.model';

@Component({
  selector: 'app-reglas',
  imports: [FormsModule],
  templateUrl: './reglas.html',
  styleUrl: './reglas.css'
})
export class Reglas implements OnInit {
  cargado = signal(false); // el formulario se muestra cuando ya llegaron los datos
  sugerencia = signal<SugerenciaInactividad | null>(null); // plazo sugerido según los ingresos del usuario
  mensaje = signal('');
  error = signal('');

  totalBeneficiarios = 0;
  maxConfirmaciones = 1;                  // lo máximo que se puede pedir: herederos y límite del plan
  limiteHerederos: number | null = null;  // límite del plan (null = sin límite)

  // Los días de inactividad son libres entre estos valores (el backend valida lo mismo)
  minDias = 7;
  maxDias = 3650;

  // Atajos para elegir con un clic los plazos más comunes
  atajos = [15, 30, 90, 180, 365];
  opcionesEspera = [7, 15, 30, 60];

  // Valores por defecto: se usan mientras el usuario no haya guardado una regla
  regla: DatosRegla = { diasInactividad: 180, minConfirmaciones: 1, diasPeriodoEspera: 15, requiereValidador: false, diasGracia: 7 };

  // Validador externo (se guarda junto con la regla cuando se exige)
  validador: Validador = { nombres: '', correo: '', telefono: '' };

  constructor(private reglaService: ReglaService) {}

  ngOnInit(): void {
    this.reglaService.getRegla().subscribe(r => {
      this.totalBeneficiarios = r.totalBeneficiarios;
      this.maxConfirmaciones = Math.max(r.maxConfirmaciones, 1);
      this.limiteHerederos = r.limiteHerederos;

      if (r.regla) {
        const { id, ...datos } = r.regla;
        this.regla = datos;
      }
      // Las confirmaciones mínimas no pueden superar los beneficiarios designados
      this.regla.minConfirmaciones = Math.min(this.regla.minConfirmaciones, this.maxConfirmaciones);

      // El formulario se muestra cuando también llegó el validador (si ya tenía uno)
      this.reglaService.getValidador().subscribe({
        next: v => {
          if (v) this.validador = { ...v, telefono: v.telefono ?? '' };
          this.cargado.set(true);
        },
        error: () => this.cargado.set(true)
      });
    });

    // Si la sugerencia falla, la pantalla funciona igual sin ella
    this.reglaService.getSugerencia().subscribe({ next: s => this.sugerencia.set(s), error: () => this.sugerencia.set(null) });
  }

  // Convierte los días a una frase fácil de leer: "≈ 6 meses"
  equivalencia(): string {
    const dias = this.regla.diasInactividad;
    if (!Number.isInteger(dias) || dias < this.minDias) return '';
    if (dias < 60) return '';
    if (dias < 365) return `≈ ${Math.round(dias / 30)} meses`;
    const anios = Math.round((dias / 365) * 10) / 10;
    return `≈ ${anios} ${anios === 1 ? 'año' : 'años'}`;
  }

  diasValidos(): boolean {
    const dias = this.regla.diasInactividad;
    return Number.isInteger(dias) && dias >= this.minDias && dias <= this.maxDias;
  }

  // Lista 1..N para el selector "k de N beneficiarios"
  opcionesConfirmaciones(): number[] {
    return Array.from({ length: this.maxConfirmaciones }, (_, i) => i + 1);
  }

  guardar(): void {
    this.mensaje.set('');
    this.error.set('');

    const guardarRegla = () => this.reglaService.guardar(this.regla).subscribe({
      next: () => this.mensaje.set(this.regla.requiereValidador ? 'Regla y validador guardados correctamente' : 'Regla guardada correctamente'),
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo guardar la regla')
    });

    // Con validador externo, primero se guarda a esa persona y después la regla
    if (!this.regla.requiereValidador) {
      guardarRegla();
      return;
    }
    this.reglaService.guardarValidador({ ...this.validador, telefono: this.validador.telefono || null }).subscribe({
      next: () => guardarRegla(),
      error: err => this.error.set(err.error?.mensaje ?? 'No se pudo guardar el validador')
    });
  }
}
