import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, IonHeader, IonToolbar, ViewWillEnter } from '@ionic/angular/standalone';
import { ApiService, mensajeError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { BusResumen } from '../../core/modelos';

@Component({
  selector: 'bm-elegir-bus',
  imports: [IonHeader, IonToolbar, IonContent],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar class="bm-toolbar">
        <div class="header-content">
          <div class="brand">
            <div class="brand-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="3" width="16" height="15" rx="3"/>
                <path d="M4 11h16"/>
                <path d="M8 18v3M16 18v3"/>
                <circle cx="8" cy="14.5" r="1"/>
                <circle cx="16" cy="14.5" r="1"/>
              </svg>
            </div>
            <div>
              <span class="brand-title">BusMetrics</span>
              <span class="brand-sub">App del Chofer</span>
            </div>
          </div>

          <button type="button" class="btn-salir" (click)="auth.salir()">
            <span>Salir</span>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </button>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content class="bm-content">
      <div class="contenedor">
        <section class="hero-card">
          <div class="hero-top">
            <span class="saludo-tag">{{ auth.usuario()?.empresa || 'Flota activa' }}</span>
            @if (!cargando()) {
              <span class="unidades-pill">{{ buses().length }} unidad{{ buses().length === 1 ? '' : 'es' }}</span>
            }
          </div>
          <h1>Hola, {{ auth.usuario()?.nombre }}</h1>
          <p>Selecciona el bus que vas a manejar hoy para activar el GPS y registrar tu turno.</p>
        </section>

        <div class="section-head">
          <h2>¿Qué bus manejas hoy?</h2>
          <span>Toca una unidad</span>
        </div>

        @if (error()) {
          <div class="error-box" role="alert">{{ error() }}</div>
        }

        @if (cargando()) {
          <div class="estado-vacio">
            <p>Cargando buses…</p>
          </div>
        } @else {
          <div class="lista-buses">
            @for (b of buses(); track b.id) {
              <button type="button" class="bus-card" [disabled]="iniciando()" (click)="elegir(b)">
                <div class="bus-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="4" y="3" width="16" height="15" rx="3"/>
                    <path d="M4 11h16"/>
                    <path d="M8 18v3M16 18v3"/>
                    <circle cx="8" cy="14.5" r="1"/>
                    <circle cx="16" cy="14.5" r="1"/>
                  </svg>
                </div>

                <div class="bus-card-info">
                  <div class="bus-card-top">
                    <span class="bus-codigo">{{ b.codigo }}</span>
                    <span class="bus-estado">
                      <span class="dot"></span>
                      Disponible
                    </span>
                  </div>
                  <p class="bus-linea">{{ b.linea || 'Sin línea asignada' }}</p>
                  @if (b.placa) {
                    <span class="bus-placa">Placa {{ b.placa }}</span>
                  }
                </div>

                <div class="bus-card-cta" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="9 18 15 12 9 6"/>
                  </svg>
                </div>
              </button>
            } @empty {
              @if (!error()) {
                <div class="estado-vacio">
                  <p>Su cooperativa todavía no tiene buses registrados.</p>
                </div>
              }
            }
          </div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    :host {
      --bm-bg: #f1f5f9;
      --bm-navy-dark: #071122;
      --bm-navy-mid: #0f2242;
      --bm-ink: #0f172a;
      --bm-muted: #64748b;
      --bm-border: #e2e8f0;
      --bm-green: #16a34a;
    }

    .bm-toolbar {
      --background: var(--bm-navy-dark);
      --color: #fff;
      --padding-start: 16px;
      --padding-end: 16px;
      --padding-top: 10px;
      --padding-bottom: 10px;
    }

    .header-content {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: rgba(59, 130, 246, 0.2);
      border: 1px solid rgba(147, 197, 253, 0.3);
      color: #93c5fd;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .brand-title {
      display: block;
      font-size: 1rem;
      font-weight: 800;
      line-height: 1.1;
      color: #fff;
    }

    .brand-sub {
      display: block;
      font-size: 0.7rem;
      color: #94a3b8;
      font-weight: 500;
    }

    .btn-salir {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #e2e8f0;
      padding: 7px 12px;
      border-radius: 10px;
      font: inherit;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
    }

    .btn-salir:active { transform: scale(0.96); }

    .bm-content { --background: var(--bm-bg); }

    .contenedor {
      max-width: 500px;
      margin: 0 auto;
      padding: 16px 16px 32px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .hero-card {
      background: radial-gradient(circle at top right, #1b3a6d 0%, var(--bm-navy-mid) 48%, var(--bm-navy-dark) 100%);
      color: #fff;
      border-radius: 22px;
      padding: 20px;
      box-shadow: 0 14px 30px rgba(7, 17, 34, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .hero-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      gap: 8px;
    }

    .saludo-tag {
      font-size: 0.74rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #93c5fd;
    }

    .unidades-pill {
      font-size: 0.74rem;
      font-weight: 700;
      color: #e2e8f0;
      background: rgba(255, 255, 255, 0.12);
      padding: 4px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .hero-card h1 {
      margin: 0 0 6px;
      font-size: 1.45rem;
      font-weight: 800;
      line-height: 1.15;
    }

    .hero-card p {
      margin: 0;
      font-size: 0.86rem;
      color: #cbd5e1;
      line-height: 1.4;
    }

    .section-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      padding: 0 4px;
    }

    .section-head h2 {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 800;
      color: var(--bm-ink);
    }

    .section-head span {
      font-size: 0.78rem;
      color: var(--bm-muted);
      font-weight: 500;
    }

    .lista-buses {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .bus-card {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 14px;
      background: #fff;
      border: 1.5px solid var(--bm-border);
      border-radius: 20px;
      padding: 16px;
      text-align: left;
      font: inherit;
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.04);
      cursor: pointer;
      transition: transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
    }

    .bus-card:active {
      transform: scale(0.98);
      border-color: var(--bm-navy-mid);
      box-shadow: 0 8px 20px rgba(15, 34, 66, 0.12);
    }

    .bus-card:disabled { opacity: 0.6; }

    .bus-card-icon {
      width: 50px;
      height: 50px;
      flex: none;
      border-radius: 15px;
      background: #eff6ff;
      border: 1px solid #dbeafe;
      color: var(--bm-navy-mid);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bus-card-info {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bus-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .bus-codigo {
      font-size: 1.18rem;
      font-weight: 800;
      color: var(--bm-ink);
    }

    .bus-estado {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.72rem;
      font-weight: 700;
      color: #166534;
      background: #dcfce7;
      padding: 3px 8px;
      border-radius: 999px;
    }

    .bus-estado .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--bm-green);
    }

    .bus-linea {
      margin: 0;
      font-size: 0.88rem;
      color: #475569;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bus-placa {
      display: inline-block;
      align-self: flex-start;
      font-size: 0.72rem;
      font-weight: 700;
      color: #475569;
      background: #f1f5f9;
      padding: 2px 8px;
      border-radius: 6px;
      letter-spacing: 0.03em;
    }

    .bus-card-cta {
      color: #94a3b8;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .error-box {
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      padding: 12px 14px;
      border-radius: 14px;
      font-size: 0.86rem;
    }

    .estado-vacio {
      background: #fff;
      border: 1.5px dashed #cbd5e1;
      border-radius: 18px;
      padding: 28px 18px;
      text-align: center;
      color: var(--bm-muted);
      font-size: 0.9rem;
    }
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
  