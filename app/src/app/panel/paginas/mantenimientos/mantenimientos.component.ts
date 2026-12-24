import { CurrencyPipe, DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, mensajeError } from '../../core/api.service';
import { porSistema } from '../../core/sistemas';
import { FiltrosHistorial, GrupoGasto, HistorialTaller, MantenimientoFlota, Pieza, TipoMantenimiento } from '../../core/modelos';
import { GastoMensualComponent } from '../../graficos/gasto-mensual.component';

interface Mes {
  clave: string;
  nombre: string;
  items: MantenimientoFlota[];
  preventivo: number;
  correctivo: number;
  total: number;
}

const MESES_VISIBLES = 12;
const FILAS_DETALLE = 20;

/** Historial de taller de toda la flota, con filtros, totales y descarga en CSV. */
@Component({
  selector: 'bm-mantenimientos',
  imports: [FormsModule, RouterLink, CurrencyPipe, DatePipe, DecimalPipe, PercentPipe, GastoMensualComponent],
  templateUrl: './mantenimientos.component.html',
  styleUrl: './mantenimientos.component.css',
})
export class MantenimientosComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  datos = signal<HistorialTaller | null>(null);
  piezas = signal<Pieza[]>([]);
  sistemas = computed(() => porSistema(this.piezas()));
  /** Buses que aparecen en el historial (incluye los dados de baja). */
  buses = signal<{ id: number; codigo: string; activo: boolean }[]>([]);
  error = signal('');
  cargando = signal(false);
  /** En el celular los filtros empiezan plegados. */
  verFiltros = signal(false);

  f: { busId: number | null; piezaId: number | null; tipo: TipoMantenimiento | null; desde: string; hasta: string } = {
    busId: null, piezaId: null, tipo: null, desde: '', hasta: '',
  };

  hayFiltros = computed(() => !!this.datos() && (this.f.busId || this.f.piezaId || this.f.tipo || this.f.desde || this.f.hasta));

  pctCorrectivo = computed(() => {
    const r = this.datos()?.resumen;
    return r && r.gastoTotal ? r.correctivos.gasto / r.gastoTotal : 0;
  });

  gastoOtros = computed(() => {
    const h = this.datos();
    return h ? h.items.filter((m) => !m.pieza).reduce((s, m) => s + m.costo, 0) : 0;
  });

  /** Qué se hizo y cuánto costó cada mes, del más reciente al más antiguo. */
  meses = computed<Mes[]>(() => {
    const mapa = new Map<string, Mes>();
    for (const m of this.datos()?.items ?? []) {
      // Mes calendario de Ecuador (UTC-5), igual que el servidor
      const clave = new Date(new Date(m.fecha).getTime() - 5 * 3_600_000).toISOString().slice(0, 7);
      const fila = mapa.get(clave) ?? { clave, nombre: nombreMes(clave), items: [], preventivo: 0, correctivo: 0, total: 0 };
      fila.items.push(m);
      if (m.tipo === 'CORRECTIVO') fila.correctivo += m.costo;
      else fila.preventivo += m.costo;
      fila.total += m.costo;
      mapa.set(clave, fila);
    }
    return [...mapa.values()].sort((a, b) => b.clave.localeCompare(a.clave));
  });
  todosLosMeses = signal(false);
  mesesVisibles = computed(() => (this.todosLosMeses() ? this.meses() : this.meses().slice(0, MESES_VISIBLES)));
  /** El detalle muestra los más recientes; el resto se pide con un botón. */
  todoElDetalle = signal(false);
  detalle = computed(() => {
    const items = this.datos()?.items ?? [];
    return this.todoElDetalle() ? items : items.slice(0, FILAS_DETALLE);
  });
  mesAbierto = signal<string | null>(null);

  abrirMes(clave: string) {
    this.mesAbierto.update((a) => (a === clave ? null : clave));
  }

  /** Las tres formas de ver en qué y con quién se gasta. */
  grupos = computed<{ titulo: string; columna: string; cuenta: string; vacio: string; duracion?: boolean; filas: GrupoGasto[] }[]>(() => {
    const r = this.datos()?.resumen;
    if (!r) return [];
    return [
      { titulo: 'Por repuesto', columna: 'Repuesto', cuenta: 'Veces', vacio: 'Ningún mantenimiento tiene repuesto anotado.', duracion: true, filas: r.porRepuesto },
      { titulo: 'Por taller o mecánico', columna: 'Taller', cuenta: 'Trabajos', vacio: 'Anote el taller al registrar un mantenimiento para compararlos aquí.', filas: r.porTaller },
      { titulo: 'Por proveedor de repuestos', columna: 'Proveedor', cuenta: 'Compras', vacio: 'Anote dónde compró el repuesto para comparar proveedores aquí.', filas: r.porProveedor },
    ];
  });

  /** Los filtros actuales, para abrir la ficha imprimible con lo mismo que se ve. */
  paramsFicha() {
    const q: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(this.f)) if (v != null && v !== '') q[k] = v as string | number;
    return q;
  }

  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    this.f.busId = q.get('busId') ? Number(q.get('busId')) : null;
    this.f.piezaId = q.get('piezaId') ? Number(q.get('piezaId')) : null;
    this.api.piezas().subscribe({ next: (p) => this.piezas.set(p) });
    // Lista de buses para el filtro: los activos de la flota y los que tienen historial
    this.api.flota().subscribe({ next: (fl) => this.sumarBuses(fl.buses.map((b) => ({ id: b.id, codigo: b.codigo, activo: true }))) });
    this.api.historial().subscribe({ next: (h) => this.sumarBuses(h.items.map((m) => m.bus)) });
    this.buscar();
  }

  private sumarBuses(lista: { id: number; codigo: string; activo: boolean }[]) {
    const mapa = new Map(this.buses().map((b) => [b.id, b]));
    for (const b of lista) if (!mapa.has(b.id)) mapa.set(b.id, b);
    this.buses.set([...mapa.values()].sort((a, b) => a.codigo.localeCompare(b.codigo)));
  }

  buscar() {
    this.cargando.set(true);
    this.error.set('');
    const filtros: FiltrosHistorial = { ...this.f };
    this.router.navigate([], {
      queryParams: { busId: this.f.busId || null, piezaId: this.f.piezaId || null },
      replaceUrl: true,
    });
    this.api.historial(filtros).subscribe({
      next: (h) => {
        this.datos.set(h);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }

  limpiar() {
    this.f = { busId: null, piezaId: null, tipo: null, desde: '', hasta: '' };
    this.buscar();
  }

  descargarCsv() {
    const h = this.datos();
    if (!h) return;
    const celda = (v: unknown) => {
      const t = v == null ? '' : String(v);
      return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const filas = [
      ['Fecha', 'Bus', 'Tipo', 'Pieza', 'Qué se hizo', 'Repuesto', 'Taller', 'Proveedor', 'Km del bus', 'Km que duró la pieza', 'Costo USD', 'Registró'],
      ...h.items.map((m) => [
        new Date(m.fecha).toLocaleDateString('es-EC'), m.bus.codigo, m.tipo === 'CORRECTIVO' ? 'Correctivo' : 'Preventivo',
        m.pieza?.nombre ?? '', m.descripcion, m.repuesto ?? '', m.taller ?? '', m.proveedor ?? '', Math.round(m.kmBus), m.kmPieza != null ? Math.round(m.kmPieza) : '',
        m.costo.toFixed(2), m.registradoPor.nombre,
      ]),
    ];
    // BOM para que Excel abra bien las tildes; punto y coma porque Excel en español usa coma decimal
    const csv = '\uFEFF' + filas.map((f) => f.map(celda).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `historial-taller-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

/** '2026-12' -> 'Diciembre 2026' */
function nombreMes(clave: string) {
  const t = new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'UTC' }).format(new Date(`${clave}-01T00:00:00Z`));
  return `${t[0].toUpperCase()}${t.slice(1)} ${clave.slice(0, 4)}`;
}
