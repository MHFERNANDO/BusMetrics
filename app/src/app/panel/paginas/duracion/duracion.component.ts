import { DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, mensajeError } from '../../core/api.service';
import { DuracionPieza } from '../../core/modelos';

interface Fila extends DuracionPieza {
  /** Diferencia con lo normal: -0.16 = se gasta 16 % antes. */
  diferencia: number;
  tono: 'antes' | 'mas' | 'igual' | 'sin-datos';
  anchoSuyo: number;
  anchoNormal: number;
}

/** Cuánto dura cada pieza en esta flota y a los cuántos km conviene revisarla. */
@Component({
  selector: 'bm-duracion',
  imports: [RouterLink, DecimalPipe, PercentPipe],
  templateUrl: './duracion.component.html',
  styleUrl: './duracion.component.css',
})
export class DuracionComponent implements OnInit {
  private api = inject(ApiService);
  private piezas = signal<DuracionPieza[] | null>(null);
  error = signal('');
  Math = Math;

  sistemas = computed(() => {
    const lista = this.piezas();
    if (!lista) return null;
    const grupos = new Map<string, Fila[]>();
    for (const p of lista) {
      const nombre = p.sistema ?? p.nombre;
      grupos.set(nombre, [...(grupos.get(nombre) ?? []), this.fila(p)]);
    }
    return [...grupos].map(([nombre, filas]) => ({ nombre, filas }));
  });

  /** La pieza que más antes se daña, si hay varias fallas que lo respalden. */
  alerta = computed(() => {
    const filas = (this.sistemas() ?? []).flatMap((s) => s.filas).filter((f) => f.fallas >= 3 && f.diferencia <= -0.1);
    return filas.sort((a, b) => a.diferencia - b.diferencia)[0] ?? null;
  });

  ngOnInit() {
    this.api.duracion().subscribe({ next: (p) => this.piezas.set(p), error: (e) => this.error.set(mensajeError(e)) });
  }

  private fila(p: DuracionPieza): Fila {
    const diferencia = (p.revisarKm - p.normalKm) / p.normalKm;
    const largo = Math.max(p.revisarKm, p.normalKm) * 1.15;
    return {
      ...p,
      diferencia,
      tono: p.cambios === 0 ? 'sin-datos' : diferencia <= -0.03 ? 'antes' : diferencia >= 0.03 ? 'mas' : 'igual',
      anchoSuyo: (p.revisarKm / largo) * 100,
      anchoNormal: (p.normalKm / largo) * 100,
    };
  }
}
