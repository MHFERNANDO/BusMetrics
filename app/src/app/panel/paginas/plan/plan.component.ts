import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ResumenPlanComponent } from '../../../compartido/resumen-plan.component';
import { ApiService, mensajeError } from '../../core/api.service';
import { PlanResumen } from '../../core/modelos';

@Component({
  selector: 'bm-plan',
  imports: [FormsModule, ResumenPlanComponent],
  template: `
    <h1>Mi plan</h1>
    <p class="muted intro">La suscripción a BusMetrics es por bus: cada bus activo ocupa un cupo de su plan.</p>

    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="ok" role="status">{{ aviso() }}</p> }

    @if (plan(); as p) {
      <div class="dos">
        <section class="tarjeta">
          <h2>Plan actual</h2>
          <p class="grande">{{ p.buses }} {{ p.buses === 1 ? 'bus' : 'buses' }}</p>
          <p class="muted">Usando {{ p.busesActivos }} de {{ p.buses }}</p>
          <span class="barra"><i [style.width.%]="(p.busesActivos / p.buses) * 100"></i></span>
          <p class="estado" [class.pendiente]="p.estado === 'PENDIENTE_PAGO'">
            {{ p.estado === 'ACTIVO' ? 'Pagado' : 'Pago pendiente: el pago en línea estará disponible pronto' }}
          </p>
        </section>

        <section class="tarjeta">
          <h2>Cambiar número de buses</h2>
          <label for="buses">¿Cuántos buses quiere cubrir?</label>
          <div class="contador">
            <button type="button" class="btn claro" (click)="mover(-1)" [disabled]="buses <= 1" aria-label="Un bus menos">−</button>
            <input id="buses" type="number" min="1" max="100" [(ngModel)]="buses">
            <button type="button" class="btn claro" (click)="mover(1)" [disabled]="buses >= 100" aria-label="Un bus más">+</button>
          </div>

          <bm-resumen-plan [buses]="buses" [precioPrimerMes]="p.precioPrimerMes" [precioMensual]="p.precioMensual" />

          <button class="btn" type="button" (click)="guardar()" [disabled]="guardando() || buses === p.buses">
            {{ guardando() ? 'Guardando…' : 'Actualizar mi plan' }}
          </button>
        </section>
      </div>
    }
  `,
  styles: `
    .intro { margin: 6px 0 22px; }
    .dos { display: grid; grid-template-columns: 1fr 1.4fr; gap: 24px; align-items: start; }
    .grande { font-size: 2rem; font-weight: 700; color: var(--navy); }
    .barra { margin: 10px 0 14px; }
    .estado { font-weight: 600; color: var(--green); }
    .estado.pendiente { color: #7a5300; background: var(--yellow-soft); padding: 8px 12px; border-radius: 10px; }
    .contador { display: flex; gap: 8px; align-items: center; margin-bottom: 16px; }
    .contador input { width: 90px; text-align: center; font-size: 1.1rem; }
    .contador .btn { margin-top: 0; width: 44px; padding: 8px 0; font-size: 1.2rem; }
    @media (max-width: 900px) { .dos { grid-template-columns: 1fr; } }
  `,
})
export class PlanComponent implements OnInit {
  private api = inject(ApiService);

  plan = signal<PlanResumen | null>(null);
  error = signal('');
  aviso = signal('');
  guardando = signal(false);
  buses = 1;

  ngOnInit() {
    this.api.plan().subscribe({
      next: (p) => {
        this.plan.set(p);
        this.buses = p.buses;
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  mover(n: number) {
    this.buses = Math.min(100, Math.max(1, Math.round(Number(this.buses) || 1) + n));
  }

  guardar() {
    this.error.set('');
    this.aviso.set('');
    this.guardando.set(true);
    this.buses = Math.min(100, Math.max(1, Math.round(Number(this.buses) || 1)));
    this.api.cambiarPlan(this.buses).subscribe({
      next: (p) => {
        this.plan.set(p);
        this.guardando.set(false);
        this.aviso.set(`Listo. Su plan ahora cubre ${p.buses} ${p.buses === 1 ? 'bus' : 'buses'}.`);
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(mensajeError(e));
      },
    });
  }
}
