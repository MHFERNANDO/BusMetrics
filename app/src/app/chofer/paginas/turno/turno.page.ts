import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent, IonHeader, IonToolbar, ToastController, ViewWillEnter,
} from '@ionic/angular/standalone';
import { environment } from '../../../../environments/environment';
import { ApiService, mensajeError } from '../../core/api.service';
import { BOTONES_REPORTE, MarcaVuelta, Sintoma, Turno } from '../../core/modelos';
import { EstadoGps, OdometroService } from '../../core/odometro.service';

const TEXTO_GPS: Record<EstadoGps, string> = {
  apagado: 'GPS apagado',
  buscando: 'Buscando señal de GPS…',
  activo: 'GPS activo, contando kilómetros',
  'sin-permiso': 'Falta permiso de ubicación. Actívelo en ajustes.',
  error: 'No se pudo leer el GPS. Revise la ubicación.',
};

@Component({
  selector: 'bm-turno',
  imports: [IonHeader, IonToolbar, IonContent, DecimalPipe, DatePipe, FormsModule],
  templateUrl: './turno.page.html',
  styleUrl: './turno.page.css',
})
export class TurnoPage implements ViewWillEnter, OnDestroy {
  private api = inject(ApiService);
  private router = inject(Router);
  private toasts = inject(ToastController);
  odo = inject(OdometroService);

  Math = Math;
  turno = signal<Turno | null>(null);
  enviando = signal<Sintoma | null>(null);
  error = signal('');
  botones = BOTONES_REPORTE;
  textoGps = TEXTO_GPS;
  simulador = environment.simulador;

  marcando = signal(false);

  /** Vueltas de la hoja de hoy, con la marca de salida si ya la tienen. */
  vueltas = computed(() => {
    const t = this.turno();
    const hoja = t?.hojaRuta;
    if (!t || !hoja) return [];
    const marcas = new Map(t.marcas.map((m) => [m.vuelta, m]));
    return hoja.vueltas.map((v, i) => ({
      n: i + 1,
      sale: v.find((h) => h) ?? '',
      llega: [...v].reverse().find((h) => h) ?? '',
      desde: hoja.paradas[v.findIndex((h) => h)] ?? '',
      marca: marcas.get(i + 1) ?? null,
    }));
  });

  /** La primera vuelta que todavía no tiene marca de salida. */
  siguienteVuelta = computed(() => this.vueltas().find((v) => !v.marca) ?? null);

  marcarSalida() {
    const t = this.turno();
    const v = this.siguienteVuelta();
    if (!t || !v || this.marcando()) return;
    this.marcando.set(true);
    this.api.marcarVuelta(t.id, v.n).subscribe({
      next: async (m: MarcaVuelta) => {
        this.marcando.set(false);
        this.turno.set({ ...t, marcas: [...t.marcas.filter((x) => x.vuelta !== m.vuelta), m] });
        const toast = await this.toasts.create({ message: `Salida de la vuelta ${v.n} guardada (${this.textoRetraso(m.retrasoMin)}).`, duration: 2500, position: 'top', color: 'dark' });
        toast.present();
      },
      error: (e) => {
        this.marcando.set(false);
        this.error.set(mensajeError(e));
      },
    });
  }

  textoRetraso(min: number | null) {
    if (min == null) return 'sin hora programada';
    if (Math.abs(min) <= 1) return 'a tiempo';
    return min > 0 ? `${min} min tarde` : `${-min} min antes`;
  }

  // Estado del modal de cierre
  mostrarCierre = signal(false);
  cerrando = signal(false);
  odometroFin = signal<number | null>(null);

  diferenciaKm = computed(() => {
    const fin = this.odometroFin();
    const t = this.turno();
    if (fin == null || Number.isNaN(fin) || !t) return null;
    const odometroInicio = this.odometroInicio(t);
    const kmReal = fin - odometroInicio;
    return kmReal - this.odo.kmTurno();
  });

  ionViewWillEnter() {
    this.api.turnoActivo().subscribe({
      next: ({ turno }) => {
        if (!turno) {
          this.router.navigate(['/bus'], { replaceUrl: true });
          return;
        }
        this.turno.set(turno);
        this.odo.iniciar(turno.id, turno.kmRecorridos);
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  ngOnDestroy() {
    this.odo.detener();
  }

  reportar(sintoma: Sintoma, texto: string) {
    this.error.set('');
    this.enviando.set(sintoma);
    this.api.reportar(sintoma).subscribe({
      next: async () => {
        this.enviando.set(null);
        const msg =
          sintoma === 'TODO_NORMAL'
            ? 'Gracias. Quedó registrado que todo va bien.'
            : `Listo. Avisamos al dueño: "${texto}".`;
        const t = await this.toasts.create({ message: msg, duration: 2500, position: 'top', color: 'dark' });
        t.present();
      },
      error: (e) => {
        this.enviando.set(null);
        this.error.set(mensajeError(e));
      },
    });
  }

  abrirCierre() {
    const t = this.turno();
    if (!t) return;
    const odometroInicio = this.odometroInicio(t);
    const sugerido = odometroInicio + this.odo.kmTurno();
    this.odometroFin.set(Number(sugerido.toFixed(1)));
    this.mostrarCierre.set(true);
  }

  cerrarModal() {
    if (this.cerrando()) return;
    this.mostrarCierre.set(false);
  }

  /** Lectura del tablero al abrir el turno (la guarda el servidor). */
  private odometroInicio(t: Turno) {
    return t.odometroInicio ?? Math.max(0, (t.bus.kmTotal ?? 0) - t.kmRecorridos);
  }

  async confirmarCierre() {
    const t = this.turno();
    if (!t || this.cerrando()) return;

    const fin = this.odometroFin();
    if (fin != null && (Number.isNaN(fin) || fin < this.odometroInicio(t))) {
      this.error.set('El odómetro final no puede ser menor que el del inicio del turno.');
      return;
    }

    this.cerrando.set(true);
    this.error.set('');

    // Primero se apaga el GPS y se mandan los km pendientes, para que el servidor compare con todo el recorrido
    await this.odo.detener();

    this.api.finalizarTurno(t.id, fin ?? undefined).subscribe({
      next: () => {
        this.cerrando.set(false);
        this.mostrarCierre.set(false);
        this.odo.olvidarTurno();
        this.router.navigate(['/bus'], { replaceUrl: true });
      },
      error: (e) => {
        this.cerrando.set(false);
        this.error.set(mensajeError(e));
        // El turno sigue abierto: se vuelve a encender el GPS
        this.odo.iniciar(t.id, this.odo.kmConfirmados());
      },
    });
  }
}
