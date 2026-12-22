import { CurrencyPipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';

export interface GastoMes {
  mes: string; // AAAA-MM
  preventivo: number;
  correctivo: number;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Barras apiladas del gasto de taller por mes: preventivo abajo, correctivo arriba. */
@Component({
  selector: 'bm-gasto-mensual',
  imports: [CurrencyPipe],
  template: `
    <figure class="grafico">
      <div class="leyenda">
        <span><i class="sw prev"></i>Preventivo</span>
        <span><i class="sw corr"></i>Correctivo</span>
      </div>
      <div class="lienzo">
        <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" aria-label="Gasto de taller por mes, preventivo y correctivo">
          @for (t of ticks(); track t) {
            <line class="grid" [attr.x1]="M.l" [attr.x2]="W - M.r" [attr.y1]="y(t)" [attr.y2]="y(t)" />
            <text class="eje" [attr.x]="M.l - 6" [attr.y]="y(t) + 3" text-anchor="end">{{ t | currency: 'USD' : 'symbol' : '1.0-0' }}</text>
          }
          @for (b of barras(); track b.mes; let i = $index) {
            <g (pointerenter)="activo.set(i)" (pointerleave)="activo.set(null)">
              <rect class="zona" [attr.x]="b.x - paso() / 2" [attr.y]="M.t" [attr.width]="paso()" [attr.height]="y(0) - M.t" />
              @if (b.preventivo > 0) {
                <path class="prev" [attr.d]="barra(b.x, 0, b.preventivo, b.correctivo === 0)" />
              }
              @if (b.correctivo > 0) {
                <path class="corr" [attr.d]="barra(b.x, b.preventivo, b.preventivo + b.correctivo, true)" />
              }
              @if (b.etiqueta) {
                <text class="eje" [attr.x]="b.x" [attr.y]="H - 6" text-anchor="middle">{{ b.etiqueta }}</text>
              }
            </g>
          }
          <line class="base" [attr.x1]="M.l" [attr.x2]="W - M.r" [attr.y1]="y(0)" [attr.y2]="y(0)" />
        </svg>
        @if (activo() != null && barras()[activo()!]; as b) {
          <div class="tip" [style.left.%]="(b.x / W) * 100">
            <b>{{ b.nombre }}</b>
            <span><i class="sw prev"></i>Preventivo {{ b.preventivo | currency: 'USD' }}</span>
            <span><i class="sw corr"></i>Correctivo {{ b.correctivo | currency: 'USD' }}</span>
            <span class="total">Total {{ b.preventivo + b.correctivo | currency: 'USD' }}</span>
          </div>
        }
      </div>
    </figure>
  `,
  styles: `
    .grafico { margin: 0; }
    .leyenda { display: flex; gap: 16px; font-size: .82rem; color: #5a6478; margin-bottom: 6px; }
    .leyenda span, .tip span { display: inline-flex; align-items: center; gap: 6px; }
    .sw { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }
    .sw.prev { background: #257de0; }
    .sw.corr { background: #f47230; }
    .lienzo { position: relative; }
    svg { width: 100%; height: auto; display: block; }
    .grid { stroke: #e2e6ee; stroke-width: 1; }
    .base { stroke: #9aa4b5; stroke-width: 1; }
    .eje { font-size: 10px; fill: #5a6478; font-family: inherit; }
    .zona { fill: transparent; }
    g:hover .zona { fill: rgba(11, 23, 45, .04); }
    .prev { fill: #257de0; }
    .corr { fill: #f47230; }
    .tip { position: absolute; top: 0; transform: translateX(-50%); background: #fff; border: 1px solid #e2e6ee; border-radius: 10px;
           box-shadow: 0 6px 18px rgba(11, 23, 45, .12); padding: 8px 10px; font-size: .8rem; color: #1b2740;
           display: flex; flex-direction: column; gap: 2px; pointer-events: none; white-space: nowrap; }
    .tip .total { font-weight: 700; margin-top: 2px; }
  `,
})
export class GastoMensualComponent {
  datos = input.required<GastoMes[]>();

  readonly W = 640;
  readonly H = 220;
  readonly M = { t: 10, r: 8, b: 22, l: 52 };
  activo = signal<number | null>(null);

  /** Rellena los meses sin gasto para que el eje de tiempo no salte. */
  meses = computed(() => {
    const d = this.datos();
    if (!d.length) return [];
    const mapa = new Map(d.map((m) => [m.mes, m]));
    const [a0, m0] = d[0].mes.split('-').map(Number);
    const [a1, m1] = d[d.length - 1].mes.split('-').map(Number);
    const lista: GastoMes[] = [];
    for (let a = a0, m = m0; a < a1 || (a === a1 && m <= m1); m === 12 ? (a++, (m = 1)) : m++) {
      const clave = `${a}-${String(m).padStart(2, '0')}`;
      lista.push(mapa.get(clave) ?? { mes: clave, preventivo: 0, correctivo: 0 });
    }
    return lista;
  });

  maximo = computed(() => {
    const max = Math.max(1, ...this.meses().map((m) => m.preventivo + m.correctivo));
    const paso = Math.pow(10, Math.floor(Math.log10(max)));
    return Math.ceil(max / paso) * paso;
  });

  ticks = computed(() => [0, 0.5, 1].map((f) => Math.round(this.maximo() * f)));

  paso = computed(() => (this.W - this.M.l - this.M.r) / Math.max(1, this.meses().length));

  barras = computed(() => {
    const lista = this.meses();
    const cada = Math.max(1, Math.ceil(lista.length / 12)); // a lo sumo ~12 etiquetas
    return lista.map((m, i) => {
      const [a, mm] = m.mes.split('-').map(Number);
      return {
        ...m,
        x: this.M.l + this.paso() * (i + 0.5),
        nombre: `${MESES[mm - 1]} ${a}`,
        etiqueta: i % cada === 0 ? `${MESES[mm - 1]} ${String(a).slice(2)}` : '',
      };
    });
  });

  y(v: number) {
    return this.H - this.M.b - (v / this.maximo()) * (this.H - this.M.b - this.M.t);
  }

  /** Segmento de barra; el de arriba lleva las esquinas redondeadas y queda un espacio de 2px entre segmentos. */
  barra(x: number, desde: number, hasta: number, arriba: boolean) {
    const ancho = Math.min(28, this.paso() * 0.6);
    const x0 = x - ancho / 2;
    const yb = this.y(desde) - (desde > 0 ? 2 : 0);
    const yt = this.y(hasta);
    const alto = Math.max(0, yb - yt);
    const r = arriba ? Math.min(4, alto, ancho / 2) : 0;
    return `M${x0},${yb} V${yt + r} Q${x0},${yt} ${x0 + r},${yt} H${x0 + ancho - r} Q${x0 + ancho},${yt} ${x0 + ancho},${yt + r} V${yb} Z`;
  }
}
