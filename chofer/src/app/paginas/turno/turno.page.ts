import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent, IonHeader, IonTitle, IonToolbar, ToastController, ViewWillEnter,
} from '@ionic/angular/standalone';
import { environment } from '../../../environments/environment';
import { ApiService, mensajeError } from '../../core/api.service';
import { BOTONES_REPORTE, Sintoma, Turno } from '../../core/modelos';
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
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, DecimalPipe, FormsModule],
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

  // Estado del modal de cierre
  mostrarCierre = signal(false);
  cerrando = signal(false);
  odometroFin = signal<number | null>(null);

  diferenciaKm = computed(() => {
    const fin = this.odometroFin();
    const t = this.turno();
    if (fin == null || Number.isNaN(fin) || !t) return null;
    const odometroInicio = Math.max(0, (t.bus.kmTotal ?? 0) - t.kmRecorridos);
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
    const odometroInicio = Math.max(0, (t.bus.kmTotal ?? 0) - t.kmRecorridos);
    const sugerido = odometroInicio + this.odo.kmTurno();
    this.odometroFin.set(Number(sugerido.toFixed(1)));
    this.mostrarCierre.set(true);
  }

  cerrarModal() {
    if (this.cerrando()) return;
    this.mostrarCierre.set(false);
  }

  async confirmarCierre() {
  const t = this.turno();
  if (!t || this.cerrando()) return;

  this.cerrando.set(true);
  this.error.set('');

  this.api.finalizarTurno(t.id, undefined).subscribe({
    next: () => {
      this.cerrando.set(false);
      this.mostrarCierre.set(false);
      this.odo.olvidarTurno();
      this.router.navigate(['/bus'], { replaceUrl: true });
    },
    error: (e) => {
      this.cerrando.set(false);
      this.mostrarCierre.set(false);
      this.error.set(mensajeError(e));
    },
  });
}

}
