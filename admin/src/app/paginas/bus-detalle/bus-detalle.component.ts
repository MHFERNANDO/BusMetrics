import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { interval, startWith, Subscription, switchMap } from 'rxjs';
import { ApiService, mensajeError } from '../../core/api.service';
import { ESTADO_TEXTO, SINTOMA_TEXTO } from '../../core/etiquetas';
import { DetalleBus, TipoMantenimiento } from '../../core/modelos';

@Component({
  selector: 'bm-bus-detalle',
  imports: [RouterLink, FormsModule, DecimalPipe, PercentPipe, DatePipe],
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
  kmEdicion = 0;

  estadoTexto = ESTADO_TEXTO;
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
    this.pollSub = interval(1000)
      .pipe(
        startWith(0),
        switchMap(() => this.api.bus(this.busId)),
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

  num(v: number | string | null | undefined): number {
    return Number(v ?? 0);
  }
}
