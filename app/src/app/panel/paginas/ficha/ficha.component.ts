import { CurrencyPipe, DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { AuthService } from '../../../compartido/auth.service';
import { ApiService, mensajeError } from '../../core/api.service';
import { ESTADO_TEXTO } from '../../core/etiquetas';
import { DetalleBus, FiltrosHistorial, HistorialTaller, MantenimientoFlota, Pieza, TipoMantenimiento } from '../../core/modelos';

/**
 * Ficha de mantenimiento lista para imprimir o guardar en PDF.
 * Con ?busId= es la ficha de un bus (datos, estado de piezas e historial); sin él, de toda la flota.
 * Respeta los mismos filtros del historial (pieza, tipo, desde, hasta).
 */
@Component({
  selector: 'bm-ficha',
  imports: [RouterLink, CurrencyPipe, DatePipe, DecimalPipe, PercentPipe],
  templateUrl: './ficha.component.html',
  styleUrl: './ficha.component.css',
})
export class FichaComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  auth = inject(AuthService);

  bus = signal<DetalleBus | null>(null);
  historial = signal<HistorialTaller | null>(null);
  piezas = signal<Pieza[]>([]);
  filtros = signal<FiltrosHistorial>({});
  error = signal('');
  emitida = new Date();
  estadoTexto = ESTADO_TEXTO;

  /** Mantenimientos sin pieza del modelo (aceite, luces, carrocería...). */
  otros = computed(() => {
    const items = this.historial()?.items.filter((m) => !m.pieza) ?? [];
    return { cantidad: items.length, gasto: items.reduce((s, m) => s + m.costo, 0) };
  });

  porTipo = computed(() => {
    const items = this.historial()?.items ?? [];
    const sub = (t: TipoMantenimiento) => {
      const l = items.filter((m) => m.tipo === t);
      return { cantidad: l.length, gasto: l.reduce((s, m) => s + m.costo, 0) };
    };
    return { preventivo: sub('PREVENTIVO'), correctivo: sub('CORRECTIVO') };
  });

  /** Detalle en orden cronológico, como una hoja de vida. */
  detalle = computed<MantenimientoFlota[]>(() => [...(this.historial()?.items ?? [])].reverse());

  periodo = computed(() => {
    const f = this.filtros();
    const items = this.historial()?.items ?? [];
    const desde = f.desde ? new Date(`${f.desde}T12:00:00`) : items.length ? new Date(items[items.length - 1].fecha) : null;
    const hasta = f.hasta ? new Date(`${f.hasta}T12:00:00`) : items.length ? new Date(items[0].fecha) : null;
    return { desde, hasta };
  });

  filtroTexto = computed(() => {
    const f = this.filtros();
    const partes: string[] = [];
    if (f.piezaId) partes.push(this.piezas().find((p) => p.id === f.piezaId)?.nombre ?? 'Una pieza');
    if (f.tipo) partes.push(f.tipo === 'PREVENTIVO' ? 'Solo preventivos' : 'Solo correctivos');
    return partes.join(' · ');
  });

  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    const num = (k: string) => (q.get(k) ? Number(q.get(k)) : null);
    const f: FiltrosHistorial = {
      busId: num('busId'),
      piezaId: num('piezaId'),
      tipo: (q.get('tipo') as TipoMantenimiento) || null,
      desde: q.get('desde'),
      hasta: q.get('hasta'),
    };
    this.filtros.set(f);
    this.api.piezas().subscribe({ next: (p) => this.piezas.set(p) });
    forkJoin({
      historial: this.api.historial(f),
      bus: f.busId ? this.api.bus(f.busId) : of(null),
    }).subscribe({
      next: ({ historial, bus }) => {
        this.historial.set(historial);
        this.bus.set(bus);
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  tieneSintoma(b: DetalleBus) {
    return b.piezas.some((p) => p.conSintoma);
  }

  imprimir() {
    window.print();
  }
}
