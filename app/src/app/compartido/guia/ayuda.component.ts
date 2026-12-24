import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { GuiaService } from './guia.service';
import { Tema, TEMAS } from './guias';

/** Centro de ayuda: cada tema abre la pantalla real y muestra ahí cómo se hace. */
@Component({
  selector: 'bm-ayuda',
  imports: [RouterLink],
  template: `
    <h1>{{ admin() ? '¿Qué quiere hacer?' : '¿Qué quieres hacer?' }}</h1>
    <p class="intro">{{ admin() ? 'Toque un tema y le mostramos cómo, en la pantalla de verdad.' : 'Toca un tema y te mostramos cómo, en la pantalla de verdad.' }}</p>
    @if (mensaje()) { <p class="mensaje" role="alert">{{ mensaje() }}</p> }

    @for (g of grupos(); track g.grupo) {
      <h2>{{ g.grupo }}</h2>
      <ul>
        @for (t of g.temas; track t.titulo) {
          <li><button type="button" (click)="abrir(t)" [disabled]="cargando()"><span><b>{{ t.titulo }}</b><small>{{ t.resumen }}</small></span><i aria-hidden="true">›</i></button></li>
        }
      </ul>
    }

    <h2>Otras opciones</h2>
    <ul>
      <li><a routerLink="/tutorial"><span><b>Repetir la práctica</b><small>El recorrido corto de bienvenida</small></span><i aria-hidden="true">›</i></a></li>
      <li>
        <label>
          <span><b>Explicar cada pantalla nueva</b><small>La primera vez que {{ admin() ? 'entra' : 'entras' }} en cada una</small></span>
          <input type="checkbox" [checked]="auto()" (change)="cambiar($any($event.target).checked)">
        </label>
      </li>
    </ul>
  `,
  styles: `
    :host { display: block; max-width: 640px; color: #1b2740; }
    h1 { margin: 0; font-size: 1.6rem; line-height: 1.15; color: #0B172D; }
    h2 { margin: 24px 0 8px; font-size: 1.05rem; color: #0B172D; }
    p { margin: 0; line-height: 1.45; }
    .intro { margin-top: 6px; color: #5a6478; }
    .mensaje { margin-top: 14px; padding: 12px 16px; border-radius: 12px; background: #FFE7A8; font-weight: 600; }
    ul { list-style: none; margin: 0; padding: 0; background: #fff; border: 1px solid #e2e6ee; border-radius: 16px; overflow: hidden; }
    li + li { border-top: 1px solid #e2e6ee; }
    li > * { display: flex; align-items: center; justify-content: space-between; gap: 14px; width: 100%; min-height: 62px; box-sizing: border-box; margin: 0 !important; padding: 10px 16px; background: none; border: 0; font: inherit; color: inherit; text-align: left; text-decoration: none; cursor: pointer; }
    li > *:hover { background: #f6f8fb; }
    b, small { display: block; }
    b { color: #0B172D; font-weight: 600; }
    small { margin-top: 2px; color: #5a6478; font-size: .88rem; font-weight: 400; }
    i { font-style: normal; font-size: 1.5rem; color: #C8102E; }
    input { width: 24px !important; height: 24px; flex: none; accent-color: #C8102E; }
  `,
})
export class AyudaComponent {
  private guia = inject(GuiaService);
  private auth = inject(AuthService);

  admin = computed(() => this.auth.usuario()?.rol === 'ADMIN');
  grupos = computed(() => TEMAS[this.auth.usuario()?.rol ?? 'ADMIN']);
  mensaje = signal('');
  cargando = signal(false);
  auto = signal(this.guia.automaticas());

  async abrir(t: Tema) {
    this.mensaje.set('');
    this.cargando.set(true);
    const m = await this.guia.pedir(t.guia, t.desde);
    this.cargando.set(false);
    if (m) {
      this.mensaje.set(m);
      document.querySelector('bm-ayuda h1')?.scrollIntoView({ block: 'center' });
    }
  }

  cambiar(si: boolean) {
    this.guia.ponerAutomaticas(si);
    this.auto.set(si);
  }
}
