import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { interval, startWith, Subscription, switchMap } from 'rxjs';
import { ApiService, mensajeError } from '../../core/api.service';
import { ESTADO_TEXTO } from '../../core/etiquetas';
import { ResumenFlota } from '../../core/modelos';

@Component({
  selector: 'bm-flota',
  imports: [RouterLink, DecimalPipe, PercentPipe],
  templateUrl: './flota.component.html',
  styleUrl: './flota.component.css',
})
export class FlotaComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private pollSub?: Subscription;

  resumen = signal<ResumenFlota | null>(null);
  error = signal('');
  estadoTexto = ESTADO_TEXTO;

  ngOnInit() {
    this.pollSub = interval(1000)
      .pipe(
        startWith(0),
        switchMap(() => this.api.flota()),
      )
      .subscribe({
        next: (data) => {
          this.resumen.set(data);
          this.error.set('');
        },
        error: (e) => this.error.set(mensajeError(e)),
      });
  }

  ngOnDestroy() {
    this.pollSub?.unsubscribe();
  }
}
