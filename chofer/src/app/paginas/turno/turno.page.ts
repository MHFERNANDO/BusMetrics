import { DecimalPipe } from '@angular/common';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  AlertController, IonContent, IonHeader, IonTitle, IonToolbar, ToastController, ViewWillEnter,
} from '@ionic/angular/standalone';
import { environment } from '../../../environments/environment';
import { ApiService, mensajeError } from '../../core/api.service';
import { BOTONES_REPORTE, Sintoma, Turno } from '../../core/modelos';
import { EstadoGps, OdometroService } from '../../core/odometro.service';

const TEXTO_GPS: Record<EstadoGps, string> = {
  apagado: 'GPS apagado',
  buscando: 'Buscando señal de GPS…',
  activo: 'GPS activo, contando kilómetros',
  'sin-permiso': 'Falta permiso de ubicación. Actívelo en los ajustes del celular.',
  error: 'No se pudo leer el GPS. Revise que la ubicación esté prendida.',
};

@Component({
  selector: 'bm-turno',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, DecimalPipe],
  templateUrl: './turno.page.html',
  styleUrl: './turno.page.css',
})
export class TurnoPage implements ViewWillEnter, OnDestroy {
  private api = inject(ApiService);
  private router = inject(Router);
  private alertas = inject(AlertController);
  private toasts = inject(ToastController);
  odo = inject(OdometroService);

  turno = signal<Turno | null>(null);
  enviando = signal<Sintoma | null>(null);
  error = signal('');
  botones = BOTONES_REPORTE;
  textoGps = TEXTO_GPS;
  simulador = environment.simulador;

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
    this.enviando.set(sintoma);
    this.api.reportar(sintoma).subscribe({
      next: async () => {
        this.enviando.set(null);
        const msg = sintoma === 'TODO_NORMAL' ? 'Gracias. Quedó registrado que todo va bien.' : `Listo. Avisamos al dueño: "${texto}".`;
        const t = await this.toasts.create({ message: msg, duration: 3000, position: 'top', color: 'dark' });
        t.present();
      },
      error: (e) => {
        this.enviando.set(null);
        this.error.set(mensajeError(e));
      },
    });
  }

  async terminar() {
    const turno = this.turno();
    if (!turno) return;
    const alerta = await this.alertas.create({
      header: '¿Terminar el turno?',
      message: `Lleva ${this.odo.kmTurno().toFixed(1)} km en ${turno.bus.codigo}.`,
      buttons: [
        { text: 'Seguir manejando', role: 'cancel' },
        {
          text: 'Terminar',
          handler: async () => {
            await this.odo.detener();
            this.api.finalizarTurno(turno.id).subscribe({
              next: () => {
                this.odo.olvidarTurno();
                this.router.navigate(['/bus'], { replaceUrl: true });
              },
              error: (e) => this.error.set(mensajeError(e)),
            });
          },
        },
      ],
    });
    await alerta.present();
  }
}
