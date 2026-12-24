import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, mensajeError } from '../../core/api.service';
import { CONFIANZA_TEXTO, SINTOMA_TEXTO } from '../../core/etiquetas';
import { ModeloPieza } from '../../core/modelos';
import { CurvaWeibullComponent } from '../../graficos/curva-weibull.component';

/** Vista del equipo: fórmulas, curvas y parámetros. No existe en la versión que se publica (ver app.routes.ts). */
@Component({
  selector: 'bm-tecnico',
  imports: [RouterLink, DecimalPipe, PercentPipe, CurvaWeibullComponent],
  templateUrl: './tecnico.component.html',
  styleUrl: './tecnico.component.css',
})
export class TecnicoComponent implements OnInit {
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
