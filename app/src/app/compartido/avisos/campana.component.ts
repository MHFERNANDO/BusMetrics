import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvisosService } from './avisos.service';

/** Campanita con el número de avisos sin leer. */
@Component({
  selector: 'bm-campana',
  imports: [RouterLink],
  template: `
    <a [routerLink]="ruta()" [attr.aria-label]="avisos.sinLeer() ? 'Avisos: ' + avisos.sinLeer() + ' sin leer' : 'Avisos'">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7M10 20a2.2 2.2 0 0 0 4 0"/></svg>
      @if (avisos.sinLeer(); as n) { <span aria-hidden="true">{{ n > 9 ? '9+' : n }}</span> }
    </a>
  `,
  styles: `
    a { position: relative; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; color: #fff; }
    svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    span { position: absolute; top: 2px; right: 0; min-width: 19px; height: 19px; padding: 0 5px; box-sizing: border-box; border-radius: 99px; background: #C8102E; color: #fff; font: 700 11px/19px system-ui, sans-serif; text-align: center; }
  `,
})
export class CampanaComponent {
  avisos = inject(AvisosService);
  ruta = input.required<string>();
}
