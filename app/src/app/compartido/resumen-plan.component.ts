import { CurrencyPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

/**
 * Vista de pago: resumen del precio por bus y formas de pago.
 * Todavía no cobra: las formas de pago se muestran como "próximamente".
 */
@Component({
  selector: 'bm-resumen-plan',
  imports: [CurrencyPipe],
  template: `
    <div class="resumen">
      <div class="linea">
        <span>{{ buses() }} {{ buses() === 1 ? 'bus' : 'buses' }} × {{ precioPrimerMes() | currency: 'USD' : 'symbol' : '1.0-0' }} el primer mes</span>
        <b>{{ totalPrimerMes() | currency: 'USD' : 'symbol' : '1.0-0' }}</b>
      </div>
      <div class="linea sub">
        <span>Desde el segundo mes: {{ buses() }} × {{ precioMensual() | currency: 'USD' : 'symbol' : '1.0-0' }}</span>
        <span>{{ totalMensual() | currency: 'USD' : 'symbol' : '1.0-0' }} al mes</span>
      </div>
      <p class="letra">Cada bus que agregue a BusMetrics suma a su plan. Sin permanencia: puede bajar el número de buses cuando quiera.</p>
    </div>

    <h3>Forma de pago</h3>
    <div class="metodos" role="list">
      <div class="metodo" role="listitem" aria-disabled="true">
        <b>Tarjeta de crédito o débito</b>
        <span>Próximamente</span>
      </div>
      <div class="metodo" role="listitem" aria-disabled="true">
        <b>Transferencia bancaria</b>
        <span>Próximamente</span>
      </div>
    </div>
    <p class="aviso">El pago en línea todavía no está activo. No se le cobrará nada ahora.</p>
  `,
  styles: `
    :host { display: block; }
    .resumen { background: #EAF1FA; border-radius: 14px; padding: 14px 16px; }
    .linea { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
    .linea b { font-size: 1.4rem; color: #0B172D; }
    .linea.sub { color: #5a6478; font-size: .92rem; margin-top: 4px; }
    .letra { color: #5a6478; font-size: .82rem; margin: 10px 0 0; }
    h3 { font-size: 1rem; color: #0B172D; margin: 20px 0 10px; }
    .metodos { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .metodo { border: 1.5px dashed #cdd5e2; border-radius: 12px; padding: 12px 14px; background: #fff; opacity: .75; }
    .metodo b { display: block; font-size: .95rem; color: #1b2740; }
    .metodo span { font-size: .78rem; font-weight: 700; color: #7a5300; background: #FFE7A8; padding: 2px 8px; border-radius: 999px; display: inline-block; margin-top: 6px; }
    .aviso { font-size: .88rem; color: #5a6478; margin: 12px 0 0; }
    @media (max-width: 480px) { .metodos { grid-template-columns: 1fr; } }
  `,
})
export class ResumenPlanComponent {
  buses = input.required<number>();
  precioPrimerMes = input(20);
  precioMensual = input(50);

  totalPrimerMes = computed(() => this.buses() * this.precioPrimerMes());
  totalMensual = computed(() => this.buses() * this.precioMensual());
}
