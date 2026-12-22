import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, mensajeError } from '../../core/api.service';
import { CONFIANZA_TEXTO, SINTOMA_TEXTO } from '../../core/etiquetas';
import { ModeloPieza } from '../../core/modelos';
import { CurvaWeibullComponent } from '../../graficos/curva-weibull.component';

/** Explica el modelo predictivo y muestra qué aprendió de los mantenimientos de la flota. */
@Component({
  selector: 'bm-modelo',
  imports: [RouterLink, DecimalPipe, PercentPipe, CurvaWeibullComponent],
  templateUrl: './modelo.component.html',
  styleUrl: './modelo.component.css',
})
export class ModeloComponent implements OnInit {
  private api = inject(ApiService);

  piezas = signal<ModeloPieza[]>([]);
  error = signal('');
  confianzaTexto = CONFIANZA_TEXTO;
  sintomaTexto = SINTOMA_TEXTO;

  ngOnInit() {
    this.api.modelo().subscribe({ next: (p) => this.piezas.set(p), error: (e) => this.error.set(mensajeError(e)) });
  }

  cambio(p: ModeloPieza) {
    return (p.km70 - p.km70Base) / p.km70Base;
  }
}
