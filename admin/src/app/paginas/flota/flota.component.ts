import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { interval, startWith, switchMap } from 'rxjs';
import { ApiService, mensajeError } from '../../core/api.service';
import { ESTADO_TEXTO } from '../../core/etiquetas';
import { ResumenFlota } from '../../core/modelos';

@Component({
  selector: 'bm-flota',
  imports: [RouterLink, DecimalPipe, PercentPipe],
  templateUrl: './flota.component.html',
  styleUrl: './flota.component.css',
})
export class FlotaComponent implements OnInit {
  private api = inject(ApiService);
  private destroyRef = inject(DestroyRef);

  resumen = signal<ResumenFlota | null>(null);
  error = signal('');
  estadoTexto = ESTADO_TEXTO;

  ngOnInit() {
    // Se actualiza sola cada 30 segundos para ver los km y reportes que llegan
    interval(30_000)
      .pipe(startWith(0), switchMap(() => this.api.flota()), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.resumen.set(r);
          this.error.set('');
        },
        error: (e) => this.error.set(mensajeError(e)),
      });
  }
}
