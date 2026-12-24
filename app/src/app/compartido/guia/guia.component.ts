import { Component, effect, ElementRef, HostListener, inject, OnDestroy, signal, untracked, viewChild } from '@angular/core';
import { GuiaService, visible } from './guia.service';

const MARGEN = 8;
const BORDE = 12;

/** Oscurece la pantalla, deja ver el elemento del paso y lo explica al lado. */
@Component({
  selector: 'bm-guia',
  template: `
    @if (g.paso(); as p) {
      <!-- El recorte deja pasar el toque solo al elemento señalado -->
      <div class="fondo" [style.clip-path]="recorte()"></div>
      @if (!p.tocar) { <div class="escudo"></div> }
      <div class="marco" [class.toca]="p.tocar" [style.transform]="'translate(' + caja().x + 'px,' + caja().y + 'px)'" [style.width.px]="caja().w" [style.height.px]="caja().h"></div>
      <div #tarjeta class="tarjeta" role="dialog" aria-modal="true" aria-labelledby="guia-t" aria-describedby="guia-d" tabindex="-1"
           [style.left.px]="pos().x" [style.top.px]="pos().y" [class.lista]="lista()">
        <div class="cab">
          <small>{{ g.indice() + 1 }} de {{ g.total() }}</small>
          <button type="button" class="x" (click)="g.cerrar()" aria-label="Cerrar la guía">×</button>
        </div>
        <b id="guia-t">{{ p.titulo }}</b>
        <p id="guia-d">{{ p.texto }}</p>
        <div class="pie">
          @if (g.indice() > 0) {
            <button type="button" class="sec" (click)="g.atras()">Atrás</button>
          } @else {
            <button type="button" class="sec" (click)="g.noMostrarMas()">No mostrar más</button>
          }
          <button type="button" class="prin" (click)="g.siguiente()">{{ g.indice() + 1 === g.total() ? 'Entendido' : 'Siguiente' }}</button>
        </div>
      </div>
    }
  `,
  styles: `
    :host { font-family: "Figtree", system-ui, sans-serif; }
    .fondo, .escudo { position: fixed; inset: 0; z-index: 10000; }
    .fondo { background: rgba(11, 23, 45, .66); }
    .marco { position: fixed; left: 0; top: 0; z-index: 10001; border-radius: 14px; box-shadow: 0 0 0 3px #F5B82E; pointer-events: none; }
    .marco.toca { animation: late 1.3s ease-out infinite; }
    .tarjeta { position: fixed; z-index: 10002; box-sizing: border-box; width: min(350px, calc(100vw - 24px)); background: #fff; color: #1b2740; border-radius: 18px; padding: 14px 18px 16px; outline: none; opacity: 0; transition: opacity .18s; }
    .tarjeta.lista { opacity: 1; }
    .cab { display: flex; justify-content: space-between; align-items: center; }
    small { color: #5a6478; font-size: .84rem; font-weight: 600; }
    b { display: block; font-size: 1.18rem; line-height: 1.2; color: #0B172D; }
    p { margin: 6px 0 14px; line-height: 1.45; white-space: pre-line; }
    .pie { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    button { font: inherit; border: 0; cursor: pointer; min-height: 44px; }
    button:focus-visible { outline: 3px solid #F5B82E; outline-offset: 2px; }
    .x { background: none; font-size: 1.6rem; line-height: 1; color: #5a6478; width: 44px; margin: -6px -12px -6px 0; }
    .sec { background: none; padding: 0; color: #5a6478; font-weight: 600; }
    .prin { background: #C8102E; color: #fff; font-weight: 700; border-radius: 99px; padding: 0 24px; }
    @keyframes late { 0% { box-shadow: 0 0 0 3px #F5B82E, 0 0 0 3px rgba(245, 184, 46, .7); } 80%, 100% { box-shadow: 0 0 0 3px #F5B82E, 0 0 0 18px rgba(245, 184, 46, 0); } }
    @media (prefers-reduced-motion: reduce) { .marco.toca { animation: none; } .tarjeta { transition: none; } }
  `,
})
export class GuiaComponent implements OnDestroy {
  g = inject(GuiaService);
  private tarjeta = viewChild<ElementRef<HTMLElement>>('tarjeta');

  caja = signal({ x: 0, y: 0, w: 0, h: 0 });
  pos = signal({ x: 12, y: 12 });
  recorte = signal('none');
  lista = signal(false);

  private objetivo: HTMLElement | null = null;
  private cuadro = 0;
  private perdido = 0;

  constructor() {
    effect(() => {
      const p = this.g.paso();
      untracked(() => (p ? this.mostrar() : this.parar()));
    });
  }

  ngOnDestroy() {
    this.parar();
  }

  @HostListener('document:keydown.escape')
  escape() {
    if (this.g.paso()) this.g.cerrar();
  }

  /** En los pasos "toque aquí", el toque real también avanza. */
  @HostListener('document:click', ['$event'])
  clic(e: Event) {
    if (!this.g.paso()?.tocar || !this.objetivo?.contains(e.target as Node)) return;
    const paso = this.g.indice();
    // Un momento para ver lo que se abrió
    setTimeout(() => this.g.indice() === paso && this.g.paso() && this.g.siguiente(), 1100);
  }

  private mostrar() {
    this.parar();
    this.lista.set(false);
    const e = (this.objetivo = visible(this.g.paso()!.sel));
    if (!e) return this.g.siguiente();
    this.perdido = 0;
    const seguir = () => {
      this.medir();
      this.cuadro = requestAnimationFrame(seguir);
    };
    this.cuadro = requestAnimationFrame(() => {
      // Al centro si la explicación cabe debajo; si no, arriba del todo para dejarle sitio
      const alto = e.getBoundingClientRect().height;
      const texto = this.tarjeta()?.nativeElement.offsetHeight ?? 200;
      e.style.scrollMarginTop = '12px';
      e.scrollIntoView({ block: alto / 2 + texto + 32 > innerHeight / 2 ? 'start' : 'center', behavior: 'auto' });
      seguir();
      this.lista.set(true);
      this.tarjeta()?.nativeElement.focus({ preventScroll: true });
    });
  }

  private parar() {
    cancelAnimationFrame(this.cuadro);
    this.objetivo = null;
  }

  /** Sigue al elemento en cada cuadro: la pantalla se actualiza sola y puede moverse. */
  private medir() {
    if (!this.objetivo?.isConnected) {
      this.objetivo = visible(this.g.paso()?.sel ?? 'x-nada');
      if (!this.objetivo) {
        if (++this.perdido > 60) this.g.siguiente();
        return;
      }
    }
    this.perdido = 0;
    const W = innerWidth;
    const H = innerHeight;
    const r = this.objetivo.getBoundingClientRect();
    // Las barras fijas de arriba y abajo tapan el contenido: se recorta a la zona visible
    const zona = this.objetivo.closest('ion-content')?.getBoundingClientRect();
    const techo = Math.max(4, zona?.top ?? 0);
    const piso = Math.min(H - 4, zona?.bottom ?? H);
    const x = Math.max(4, r.left - MARGEN);
    const y = Math.max(techo, r.top - MARGEN);
    const w = Math.min(W - 4, r.right + MARGEN) - x;
    const alto = this.tarjeta()?.nativeElement.offsetHeight ?? 200;
    const ancho = this.tarjeta()?.nativeElement.offsetWidth ?? 340;
    let h = Math.max(24, Math.min(piso, r.bottom + MARGEN) - y);

    let px = Math.min(Math.max(BORDE, x + w / 2 - ancho / 2), W - ancho - BORDE);
    let py: number;
    if (y + h + BORDE + alto <= H - BORDE) py = y + h + BORDE;
    else if (y - BORDE - alto >= BORDE) py = y - BORDE - alto;
    else {
      // Muy alto para caber entero: se ilumina la parte de arriba y la explicación va debajo
      h = Math.max(48, H - y - alto - BORDE * 2);
      py = Math.min(y + h + BORDE, H - alto - BORDE);
    }

    const c = this.caja();
    if (Math.abs(c.x - x) + Math.abs(c.y - y) + Math.abs(c.w - w) + Math.abs(c.h - h) > 0.5) {
      this.caja.set({ x, y, w, h });
      const f = (n: number) => n.toFixed(1);
      this.recorte.set(`path(evenodd, "M0 0H${W}V${H}H0Z M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z")`);
    }
    const p = this.pos();
    if (Math.abs(p.x - px) + Math.abs(p.y - py) > 0.5) this.pos.set({ x: px, y: py });
  }
}
