import { CurrencyPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

export interface TramoPrecio {
  desde: number;
  precio: number;
}

/** Respaldo por si el servidor no responde. Los precios vigentes están en backend/src/plan/precios.ts */
export const PRIMER_MES_RESPALDO = 15;
export const TRAMOS_RESPALDO: TramoPrecio[] = [
  { desde: 1, precio: 25 },
  { desde: 2, precio: 22 },
  { desde: 5, precio: 20 },
];

/**
 * Vista de pago: resumen del precio por bus y formas de pago.
 * Todavía no cobra: las formas de pago se muestran como "próximamente".
 */
@Component({
  selector: 'bm-resumen-plan',
  imports: [CurrencyPipe],
  template: `
    <div class="resumen">
      <span class="oferta">Oferta de lanzamiento: primer mes a {{ precioPrimerMes() | currency: 'USD' : 'symbol' : '1.0-0' }} por bus</span>
      <div class="linea">
        <span>{{ buses() }} {{ buses() === 1 ? 'bus' : 'buses' }} × {{ precioPrimerMes() | currency: 'USD' : 'symbol' : '1.0-0' }} el primer mes</span>
        <b>{{ totalPrimerMes() | currency: 'USD' : 'symbol' : '1.0-0' }}</b>
      </div>
      <div class="linea sub">
        <span>Desde el segundo mes: {{ buses() }} × {{ precioMensual() | currency: 'USD' : 'symbol' : '1.0-0' }}</span>
        <span>{{ totalMensual() | currency: 'USD' : 'symbol' : '1.0-0' }} al mes</span>
      </div>
      <ul class="tramos" aria-label="Precio mensual por bus según el plan">
        @for (t of filas(); track t.desde) {
          <li [class.actual]="t.actual" [attr.aria-current]="t.actual ? 'true' : null">
            <span>{{ t.texto }}</span>
            <b>{{ t.precio | currency: 'USD' : 'symbol' : '1.0-0' }}</b>
            <small>por bus al mes</small>
          </li>
        }
      </ul>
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
    .oferta { display: inline-block; background: #FFE7A8; color: #7a5300; font-weight: 700; font-size: .8rem; padding: 3px 10px; border-radius: 999px; margin-bottom: 10px; }
    .tramos { list-style: none; margin: 14px 0 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .tramos li { background: #fff; border: 1.5px solid #dbe4f0; border-radius: 12px; padding: 8px; text-align: center; color: #5a6478; }
    .tramos li.actual { border-color: #C8102E; color: #1b2740; }
    .tramos span, .tramos small { display: block; font-size: .78rem; }
    .tramos b { font-size: 1.15rem; color: #0B172D; }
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
  precioPrimerMes = input(PRIMER_MES_RESPALDO);
  tramos = input<TramoPrecio[]>(TRAMOS_RESPALDO);

  /** Precio por bus del tramo que corresponde al número de buses. */
  precioMensual = computed(() =>
    this.tramos().reduce((precio, t) => (this.buses() >= t.desde ? t.precio : precio), this.tramos()[0].precio),
  );

  filas = computed(() => {
    const lista = this.tramos();
    return lista.map((t, i) => {
      const hasta = lista[i + 1] ? lista[i + 1].desde - 1 : null;
      const texto = hasta == null ? `${t.desde} o más buses` : hasta === t.desde ? (t.desde === 1 ? '1 bus' : `${t.desde} buses`) : `${t.desde} a ${hasta} buses`;
      return { ...t, texto, actual: this.buses() >= t.desde && (hasta == null || this.buses() <= hasta) };
    });
  });

  totalPrimerMes = computed(() => this.buses() * this.precioPrimerMes());
  totalMensual = computed(() => this.buses() * this.precioMensual());
}
