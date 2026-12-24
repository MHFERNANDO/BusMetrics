import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';

export interface PuntoVida {
  km: number;
  falla: boolean;
}

const F = (km: number, beta: number, eta: number) => (km <= 0 ? 0 : 1 - Math.exp(-Math.pow(km / eta, beta)));
const KM_PARA = (p: number, beta: number, eta: number) => eta * Math.pow(-Math.log(1 - p), 1 / beta);

/**
 * Curva de probabilidad de falla acumulada (Weibull) de una pieza.
 * Muestra el η aprendido de la flota, el del catálogo, los umbrales de 40 % y 70 %,
 * dónde está hoy la pieza y, si se pasan, las vidas reales registradas en el taller.
 */
@Component({
  selector: 'bm-curva-weibull',
  imports: [DecimalPipe, PercentPipe],
  template: `
    <figure class="curva">
      <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" [attr.aria-label]="descripcion()"
           (pointermove)="mover($event)" (pointerleave)="cursor.set(null)">
        <!-- umbrales -->
        <line class="umbral" [attr.x1]="M.l" [attr.x2]="W - M.r" [attr.y1]="y(0.7)" [attr.y2]="y(0.7)" />
        <text class="eje" [attr.x]="W - M.r" [attr.y]="y(0.7) - 4" text-anchor="end">70 % revisar</text>
        <line class="umbral suave" [attr.x1]="M.l" [attr.x2]="W - M.r" [attr.y1]="y(0.4)" [attr.y2]="y(0.4)" />
        <text class="eje" [attr.x]="W - M.r" [attr.y]="y(0.4) - 4" text-anchor="end">40 %</text>

        <!-- ejes -->
        <line class="base" [attr.x1]="M.l" [attr.x2]="W - M.r" [attr.y1]="y(0)" [attr.y2]="y(0)" />
        @for (t of ticksX(); track t; let ultimo = $last; let primero = $first) {
          <text class="eje" [attr.x]="x(t)" [attr.y]="H - 6" [attr.text-anchor]="ultimo ? 'end' : primero ? 'start' : 'middle'">
            {{ t === 0 ? '0 km' : (t / 1000 | number: '1.0-0') + ' mil' }}
          </text>
        }
        <text class="eje" [attr.x]="M.l - 6" [attr.y]="y(1) + 4" text-anchor="end">100 %</text>
        <text class="eje" [attr.x]="M.l - 6" [attr.y]="y(0) + 4" text-anchor="end">0</text>

        <!-- horizonte (próximos 30 días) -->
        @if (horizonteKm() && kmUso() != null) {
          <rect class="horizonte" [attr.x]="x(kmUso()!)" [attr.y]="M.t"
                [attr.width]="Math.max(0, x(kmUso()! + horizonteKm()!) - x(kmUso()!))" [attr.height]="y(0) - M.t" />
        }

        <!-- curvas -->
        @if (mostrarBase()) {
          <path class="linea catalogo" [attr.d]="camino(etaBase()!)" />
        }
        <path class="linea aprendida" [attr.d]="camino(eta())" />

        <!-- vidas registradas en el taller -->
        @for (v of vidas(); track $index) {
          <circle [class]="v.falla ? 'vida falla' : 'vida censura'" [attr.cx]="x(v.km)" [attr.cy]="y(F(v.km, beta(), eta()))" r="4.5">
            <title>{{ v.falla ? 'Falló' : 'Se cambió antes de fallar' }} a los {{ v.km | number: '1.0-0' }} km</title>
          </circle>
        }

        <!-- hoy -->
        @if (kmUso() != null) {
          <line class="hoy" [attr.x1]="x(kmUso()!)" [attr.x2]="x(kmUso()!)" [attr.y1]="M.t" [attr.y2]="y(0)" />
          <circle class="punto" [attr.cx]="x(kmUso()!)" [attr.cy]="y(F(kmUso()!, beta(), eta()))" r="5" />
          @if (riesgo() != null && riesgo()! > F(kmUso()!, beta(), eta()) + 0.01) {
            <line class="salto" [attr.x1]="x(kmUso()!)" [attr.x2]="x(kmUso()!)"
                  [attr.y1]="y(F(kmUso()!, beta(), eta()))" [attr.y2]="y(riesgo()!)" />
            <circle class="punto sintoma" [attr.cx]="x(kmUso()!)" [attr.cy]="y(riesgo()!)" r="5" />
          }
        }

        <!-- lectura al pasar el mouse -->
        @if (cursor(); as c) {
          <line class="cruz" [attr.x1]="x(c)" [attr.x2]="x(c)" [attr.y1]="M.t" [attr.y2]="y(0)" />
          <circle class="punto cursor" [attr.cx]="x(c)" [attr.cy]="y(F(c, beta(), eta()))" r="4" />
        }
      </svg>

      <figcaption>
        @if (cursor(); as c) {
          A los <b>{{ c | number: '1.0-0' }} km</b>: {{ F(c, beta(), eta()) | percent: '1.0-0' }} de probabilidad de haber fallado
          @if (mostrarBase()) { <span class="muted">(catálogo: {{ F(c, beta(), etaBase()!) | percent: '1.0-0' }})</span> }
        } @else {
          <span class="ley"><i class="sw aprendida"></i>{{ mostrarBase() ? 'Aprendida de su flota' : 'Curva de la pieza' }}</span>
          @if (mostrarBase()) { <span class="ley"><i class="sw catalogo"></i>Catálogo</span> }
          @if (kmUso() != null) { <span class="ley"><i class="dot"></i>Hoy</span> }
          @if (horizonteKm() && kmUso() != null) { <span class="ley"><i class="sw horiz"></i>Próximos {{ horizonteDias() ? horizonteDias() + ' días' : (horizonteKm()! | number: '1.0-0') + ' km' }}</span> }
          @if (vidas().length) {
            <span class="ley"><i class="dot falla"></i>Falló</span>
            <span class="ley"><i class="dot censura"></i>Cambio preventivo</span>
          }
        }
      </figcaption>
    </figure>
  `,
  styles: `
    .curva { margin: 0; }
    svg { width: 100%; height: auto; display: block; touch-action: none; cursor: crosshair; }
    .base { stroke: #9aa4b5; stroke-width: 1; }
    .umbral { stroke: #c8102e; stroke-width: 1; stroke-dasharray: 4 4; opacity: .55; }
    .umbral.suave { stroke: #9aa4b5; opacity: .8; }
    .eje { font-size: 11px; fill: #5a6478; font-family: inherit; }
    .horizonte { fill: #257de0; opacity: .08; }
    .linea { fill: none; stroke-width: 2; stroke-linecap: round; }
    .aprendida { stroke: #257de0; }
    .catalogo { stroke: #f47230; stroke-dasharray: 5 4; }
    .hoy { stroke: #1b2740; stroke-width: 1; opacity: .35; }
    .punto { fill: #1b2740; stroke: #fff; stroke-width: 2; }
    .punto.sintoma { fill: #c8102e; }
    .punto.cursor { fill: #257de0; }
    .salto { stroke: #c8102e; stroke-width: 2; stroke-dasharray: 2 3; }
    .cruz { stroke: #257de0; stroke-width: 1; opacity: .5; }
    .vida { stroke: #fff; stroke-width: 2; }
    .vida.falla { fill: #f47230; }
    .vida.censura { fill: #fff; stroke: #5a6478; stroke-width: 1.5; }
    figcaption { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: .8rem; color: #5a6478; min-height: 1.4em; margin-top: 4px; }
    figcaption b { color: #1b2740; }
    .ley { display: inline-flex; align-items: center; gap: 6px; }
    .sw { display: inline-block; width: 16px; height: 0; border-top: 2px solid #257de0; }
    .sw.catalogo { border-top: 2px dashed #f47230; }
    .sw.horiz { height: 10px; border: 0; background: rgba(37, 125, 224, .15); border-radius: 2px; }
    .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #1b2740; }
    .dot.falla { background: #f47230; }
    .dot.censura { background: #fff; border: 1.5px solid #5a6478; }
  `,
})
export class CurvaWeibullComponent {
  beta = input.required<number>();
  eta = input.required<number>();
  etaBase = input<number | null>(null);
  kmUso = input<number | null>(null);
  riesgo = input<number | null>(null);
  horizonteKm = input<number | null>(null);
  horizonteDias = input<number | null>(null);
  vidas = input<PuntoVida[]>([]);

  readonly W = 470;
  readonly H = 190;
  readonly M = { t: 12, r: 6, b: 24, l: 40 };
  readonly F = F;
  readonly Math = Math;
  cursor = signal<number | null>(null);

  mostrarBase = computed(() => {
    const b = this.etaBase();
    return b != null && Math.abs(b - this.eta()) / b > 0.01;
  });

  /** El eje llega hasta el 97 % de la curva, o un poco más allá de la pieza o de las vidas registradas. */
  xMax = computed(() => {
    const candidatos = [KM_PARA(0.97, this.beta(), this.eta())];
    const base = this.etaBase();
    if (base) candidatos.push(KM_PARA(0.97, this.beta(), base));
    const uso = this.kmUso();
    if (uso != null) candidatos.push((uso + (this.horizonteKm() ?? 0)) * 1.1);
    for (const v of this.vidas()) candidatos.push(v.km * 1.05);
    const max = Math.max(...candidatos);
    const paso = max > 40000 ? 10000 : 5000;
    return Math.ceil(max / paso) * paso;
  });

  ticksX = computed(() => {
    const max = this.xMax();
    // Como máximo seis números en el eje, para que no se encimen
    const paso = [5000, 10000, 20000, 25000, 50000, 100000].find((p) => max / p <= 6) ?? Math.ceil(max / 6 / 100000) * 100000;
    return Array.from({ length: Math.floor(max / paso) + 1 }, (_, i) => i * paso);
  });

  descripcion = computed(() => {
    const uso = this.kmUso();
    const hoy = uso != null ? ` Hoy lleva ${Math.round(uso)} km y su probabilidad es ${Math.round(F(uso, this.beta(), this.eta()) * 100)} %.` : '';
    return `Probabilidad de falla según los km de uso. Llega al 70 % a los ${Math.round(KM_PARA(0.7, this.beta(), this.eta()))} km.${hoy}`;
  });

  x(km: number) {
    return this.M.l + (km / this.xMax()) * (this.W - this.M.l - this.M.r);
  }

  y(p: number) {
    return this.H - this.M.b - p * (this.H - this.M.b - this.M.t);
  }

  camino(eta: number) {
    const pasos = 80;
    const max = this.xMax();
    let d = '';
    for (let i = 0; i <= pasos; i++) {
      const km = (i / pasos) * max;
      d += `${i ? 'L' : 'M'}${this.x(km).toFixed(1)},${this.y(F(km, this.beta(), eta)).toFixed(1)}`;
    }
    return d;
  }

  mover(ev: PointerEvent) {
    const svg = ev.currentTarget as SVGSVGElement;
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * this.W;
    const km = ((px - this.M.l) / (this.W - this.M.l - this.M.r)) * this.xMax();
    this.cursor.set(km < 0 || km > this.xMax() ? null : Math.round(km / 100) * 100);
  }
}
