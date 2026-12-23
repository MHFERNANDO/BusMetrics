import { CurrencyPipe, DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, EMPTY, filter, interval, startWith, Subscription, switchMap } from 'rxjs';
import { CADA_MS } from '../../core/refresco';
import { ApiService, mensajeError } from '../../core/api.service';
import { CONFIANZA_TEXTO, ESTADO_TEXTO, SINTOMA_TEXTO } from '../../core/etiquetas';
import { CurvaWeibullComponent } from '../../graficos/curva-weibull.component';
import { DetalleBus, TipoMantenimiento, Turno } from '../../core/modelos';

@Component({
  selector: 'bm-bus-detalle',
  imports: [RouterLink, FormsModule, DecimalPipe, PercentPipe, DatePipe, CurrencyPipe, CurvaWeibullComponent],
  templateUrl: './bus-detalle.component.html',
  styleUrl: './bus-detalle.component.css',
})
export class BusDetalleComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);
  private pollSub?: Subscription;

  bus = signal<DetalleBus | null>(null);
  error = signal('');
  aviso = signal('');
  guardando = signal(false);

  editandoPieza = signal<number | null>(null);
    piezasAbiertas = signal<Set<number>>(new Set());

  toggleSubPiezas(piezaId: number) {
    this.piezasAbiertas.update((actual) => {
      const nuevo = new Set(actual);
      if (nuevo.has(piezaId)) {
        nuevo.delete(piezaId);
      } else {
        nuevo.add(piezaId);
      }
      return nuevo;
    });
  }

  estaAbierto(piezaId: number): boolean {
    return this.piezasAbiertas().has(piezaId);
  }

  kmEdicion = 0;

  estadoTexto = ESTADO_TEXTO;
  confianzaTexto = CONFIANZA_TEXTO;

  /** Totales del historial de este bus. */
  resumenTaller = computed(() => {
    const b = this.bus();
    if (!b || !b.mantenimientos.length) return null;
    const costos = b.mantenimientos.map((m) => ({ costo: Number(m.costo), corr: m.tipo === 'CORRECTIVO', km: m.kmBus }));
    const gasto = costos.reduce((s, c) => s + c.costo, 0);
    const corr = costos.filter((c) => c.corr).reduce((s, c) => s + c.costo, 0);
    const kmMin = Math.min(...costos.map((c) => c.km));
    const recorrido = b.kmTotal - kmMin;
    return {
      cantidad: costos.length,
      gasto,
      gastoCorr: corr,
      gastoPrev: gasto - corr,
      pctCorrectivo: gasto ? corr / gasto : 0,
      // Costo por 100 km desde el primer mantenimiento registrado
      costoKm: recorrido > 500 ? (gasto / recorrido) * 100 : null,
    };
  });
  sintomaTexto = SINTOMA_TEXTO;

  mant: {
    piezaId: number | null;
    tipo: TipoMantenimiento;
    descripcion: string;
    repuesto: string;
    costo: number;
  } = {
    piezaId: null,
    tipo: 'CORRECTIVO',
    descripcion: '',
    repuesto: '',
    costo: 0,
  };

  private busId = 0;

  ngOnInit() {
    this.busId = Number(this.route.snapshot.paramMap.get('id'));
    this.pollSub = interval(CADA_MS)
      .pipe(
        startWith(0),
        // Si la pestaña está oculta no se consulta al servidor
        filter(() => !document.hidden),
        // Un error de red no detiene la actualización: se muestra y se reintenta en el siguiente ciclo
        switchMap(() =>
          this.api.bus(this.busId).pipe(
            catchError((e) => {
              this.error.set(mensajeError(e));
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe({
        next: (data) => {
          this.bus.set(data);
          this.error.set('');
        },
        error: (e) => this.error.set(mensajeError(e)),
      });
  }

  ngOnDestroy() {
    this.pollSub?.unsubscribe();
  }

  recargar() {
    this.api.bus(this.busId).subscribe({
      next: (data) => {
        this.bus.set(data);
        this.error.set('');
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  editarPieza(p: DetalleBus['piezas'][number]) {
  this.editandoPieza.set(p.piezaId);
  this.kmEdicion = Math.round(p.kmUso);
}

  guardarPieza(p: DetalleBus['piezas'][number]) {
    this.api.ajustarPieza(this.busId, p.piezaId, Number(this.kmEdicion) || 0).subscribe({
      next: () => {
        this.editandoPieza.set(null);
        this.recargar();
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }


  registrarMantenimiento() {
    if (!this.mant.descripcion.trim()) {
      this.error.set('Escriba qué se hizo en el mantenimiento.');
      return;
    }
    this.guardando.set(true);
    this.error.set('');
    this.aviso.set('');

    this.api
      .crearMantenimiento({
        busId: this.busId,
        piezaId: this.mant.piezaId ?? undefined,
        tipo: this.mant.tipo,
        descripcion: this.mant.descripcion.trim(),
        repuesto: this.mant.repuesto.trim() || undefined,
        costo: Number(this.mant.costo) || 0,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.aviso.set('Mantenimiento guardado.');
          this.mant = {
            piezaId: null,
            tipo: 'CORRECTIVO',
            descripcion: '',
            repuesto: '',
            costo: 0,
          };
          this.recargar();
        },
        error: (e) => {
          this.guardando.set(false);
          this.error.set(mensajeError(e));
        },
      });
  }

  atender(reporteId: number) {
    this.api.atenderReporte(reporteId).subscribe({
      next: () => this.recargar(),
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  /** Retraso promedio de las vueltas marcadas en un turno. */
  puntualidad(t: Turno) {
    const r = (t.marcas ?? []).map((m) => m.retrasoMin).filter((x): x is number => x != null);
    if (!r.length) return '';
    const prom = Math.round(r.reduce((a, b) => a + b, 0) / r.length);
    if (Math.abs(prom) <= 1) return 'salió a tiempo';
    return prom > 0 ? `en promedio ${prom} min tarde` : `en promedio ${-prom} min antes`;
  }

  num(v: number | string | null | undefined): number {
    return Number(v ?? 0);
  }
}
