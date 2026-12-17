import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, mensajeError } from '../../core/api.service';
import { SINTOMA_TEXTO } from '../../core/etiquetas';
import { Reporte } from '../../core/modelos';

@Component({
  selector: 'bm-reportes',
  imports: [RouterLink, DatePipe, DecimalPipe],
  templateUrl: './reportes.component.html',
  styleUrl: './reportes.component.css',
})
export class ReportesComponent implements OnInit {
  private api = inject(ApiService);

  reportes = signal<Reporte[]>([]);
  soloPendientes = signal(true);
  error = signal('');
  sintomaTexto = SINTOMA_TEXTO;

  ngOnInit() {
    this.cargar();
  }

  ver(pendientes: boolean) {
    this.soloPendientes.set(pendientes);
    this.cargar();
  }

  cargar() {
    this.api.reportes(this.soloPendientes()).subscribe({
      next: (r) => this.reportes.set(r),
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  atender(id: number) {
    this.api.atenderReporte(id).subscribe({ next: () => this.cargar(), error: (e) => this.error.set(mensajeError(e)) });
  }
}
