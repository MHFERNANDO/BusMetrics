import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, mensajeError } from '../../core/api.service';
import { ESTADO_TEXTO, SINTOMA_TEXTO } from '../../core/etiquetas';
import { DetalleBus, SaludPieza, TipoMantenimiento } from '../../core/modelos';

@Component({
  selector: 'bm-bus-detalle',
  imports: [RouterLink, FormsModule, DecimalPipe, PercentPipe, DatePipe],
  templateUrl: './bus-detalle.component.html',
  styleUrl: './bus-detalle.component.css',
})
export class BusDetalleComponent implements OnInit {
  private api = inject(ApiService);

  /** Viene de la ruta /buses/:id */
  id = input.required<string>();

  bus = signal<DetalleBus | null>(null);
  error = signal('');
  aviso = signal('');
  guardando = signal(false);
  estadoTexto = ESTADO_TEXTO;
  sintomaTexto = SINTOMA_TEXTO;

  // Formulario de mantenimiento
  mant = { piezaId: null as number | null, tipo: 'CORRECTIVO' as TipoMantenimiento, descripcion: '', repuesto: '', costo: null as number | null };

  // Edición de "km desde el último cambio"
  editandoPieza = signal<number | null>(null);
  kmEdicion = 0;

  ngOnInit() {
    this.cargar();
  }

  num(v: string | number) {
    return Number(v);
  }

  cargar() {
    this.api.bus(Number(this.id())).subscribe({
      next: (b) => this.bus.set(b),
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  editarPieza(p: SaludPieza) {
    this.editandoPieza.set(p.piezaId);
    this.kmEdicion = Math.round(p.kmUso);
  }

  guardarPieza(p: SaludPieza) {
    this.api.ajustarPieza(this.bus()!.id, p.piezaId, Number(this.kmEdicion)).subscribe({
      next: () => {
        this.editandoPieza.set(null);
        this.cargar();
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  atender(id: number) {
    this.api.atenderReporte(id).subscribe({ next: () => this.cargar(), error: (e) => this.error.set(mensajeError(e)) });
  }

  registrarMantenimiento() {
    const b = this.bus()!;
    if (!this.mant.descripcion.trim() || this.mant.costo == null) {
      this.error.set('Escriba qué se hizo y cuánto costó.');
      return;
    }
    this.error.set('');
    this.guardando.set(true);
    this.api
      .crearMantenimiento({
        busId: b.id,
        piezaId: this.mant.piezaId ?? undefined,
        tipo: this.mant.tipo,
        descripcion: this.mant.descripcion,
        repuesto: this.mant.repuesto || undefined,
        costo: Number(this.mant.costo),
      })
      .subscribe({
        next: () => {
          const pieza = b.piezas.find((p) => p.piezaId === this.mant.piezaId);
          this.aviso.set(pieza ? `Mantenimiento guardado. El contador de ${pieza.nombre.toLowerCase()} volvió a cero.` : 'Mantenimiento guardado.');
          this.mant = { piezaId: null, tipo: 'CORRECTIVO', descripcion: '', repuesto: '', costo: null };
          this.guardando.set(false);
          this.cargar();
        },
        error: (e) => {
          this.error.set(mensajeError(e));
          this.guardando.set(false);
        },
      });
  }
}
