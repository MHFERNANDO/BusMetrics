import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar, ViewWillEnter } from '@ionic/angular/standalone';
import { ApiService, mensajeError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { BusResumen } from '../../core/modelos';

@Component({
  selector: 'bm-elegir-bus',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>¿Qué bus maneja hoy?</ion-title>
        <ion-buttons slot="end"><ion-button (click)="auth.salir()">Salir</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="contenedor">
        <p class="muted">Hola, {{ auth.usuario()?.nombre }}. Toque su bus para empezar el turno.</p>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        @if (cargando()) { <p class="muted">Cargando buses…</p> }
        @for (b of buses(); track b.id) {
          <button class="bus" type="button" [disabled]="iniciando()" (click)="elegir(b)">
            <b>{{ b.codigo }}</b>
            <span>{{ b.linea || '' }}</span>
          </button>
        } @empty {
          @if (!cargando() && !error()) { <p>Su cooperativa todavía no tiene buses registrados.</p> }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .bus { display: block; width: 100%; text-align: left; background: #fff; border: 2px solid var(--bm-line); border-radius: 18px; padding: 18px 20px; margin-bottom: 12px; font: inherit; color: inherit; }
    .bus:active { border-color: var(--bm-navy); background: #eaf1fa; }
    .bus b { display: block; font-size: 1.5rem; color: var(--bm-navy); }
    .bus span { color: var(--bm-muted); }
  `,
})
export class ElegirBusPage implements ViewWillEnter {
  private api = inject(ApiService);
  private router = inject(Router);
  auth = inject(AuthService);

  buses = signal<BusResumen[]>([]);
  cargando = signal(true);
  iniciando = signal(false);
  error = signal('');

  ionViewWillEnter() {
    this.cargando.set(true);
    // Si ya tiene un turno abierto (por ejemplo, cerró la app), lo retomamos
    this.api.turnoActivo().subscribe({
      next: ({ turno }) => {
        if (turno) {
          this.router.navigate(['/turno'], { replaceUrl: true });
          return;
        }
        this.api.buses().subscribe({
          next: (b) => {
            this.buses.set(b);
            this.cargando.set(false);
          },
          error: (e) => this.fallo(e),
        });
      },
      error: (e) => this.fallo(e),
    });
  }

  elegir(bus: BusResumen) {
    this.iniciando.set(true);
    this.api.iniciarTurno(bus.id).subscribe({
      next: () => {
        this.iniciando.set(false);
        this.router.navigate(['/turno'], { replaceUrl: true });
      },
      error: (e) => {
        this.iniciando.set(false);
        this.fallo(e);
      },
    });
  }

  private fallo(e: unknown) {
    this.error.set(mensajeError(e));
    this.cargando.set(false);
  }
}
