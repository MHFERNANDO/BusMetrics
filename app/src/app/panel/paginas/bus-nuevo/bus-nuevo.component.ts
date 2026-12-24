import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, mensajeError } from '../../core/api.service';
import { porSistema } from '../../core/sistemas';
import { Pieza } from '../../core/modelos';

@Component({
  selector: 'bm-bus-nuevo',
  imports: [FormsModule, RouterLink],
  templateUrl: './bus-nuevo.component.html',
  styleUrl: './bus-nuevo.component.css',
})
export class BusNuevoComponent implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);

  piezas = signal<Pieza[]>([]);
  error = signal('');
  guardando = signal(false);

  form = { codigo: '', placa: '', linea: '', kmTotal: 0 };
  sistemas = computed(() => porSistema(this.piezas()));
  /** Km desde el último cambio, por id de pieza. Una parte vacía toma los km de su sistema. */
  kmPieza: Record<number, number | null> = {};

  ngOnInit() {
    this.api.piezas().subscribe({
      next: (p) => {
        this.piezas.set(p);
        p.forEach((x) => (this.kmPieza[x.id] = x.sistemaPadreId == null ? 0 : null));
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  guardar() {
    if (!this.form.codigo.trim()) {
      this.error.set('Ponga un código o número de disco para el bus.');
      return;
    }
    this.error.set('');
    this.guardando.set(true);
    this.api
      .crearBus({
        codigo: this.form.codigo,
        placa: this.form.placa || undefined,
        linea: this.form.linea || undefined,
        kmTotal: Number(this.form.kmTotal) || 0,
        piezas: this.piezas()
          .filter((p) => this.kmPieza[p.id] != null)
          .map((p) => ({ piezaId: p.id, kmDesdeCambio: Math.max(0, Number(this.kmPieza[p.id]) || 0) })),
      })
      .subscribe({
        next: (bus) => this.router.navigate(['/panel/buses', bus.id]),
        error: (e) => {
          this.error.set(mensajeError(e));
          this.guardando.set(false);
        },
      });
  }
}
