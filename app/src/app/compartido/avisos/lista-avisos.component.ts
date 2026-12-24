import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { AvisosService } from './avisos.service';

/** Lista de avisos y estado de las notificaciones en este celular. La usan el propietario y el conductor. */
@Component({
  selector: 'bm-lista-avisos',
  imports: [DatePipe],
  template: `
    <div class="cab">
      <h1>Avisos</h1>
      @if (s.sinLeer()) { <button type="button" class="marcar" (click)="s.marcarTodos()">Marcar todo como leído</button> }
    </div>

    <div class="estado" [class.bien]="s.push() === 'activo' && s.servidorListo()">
      <p>
        @switch (s.push()) {
          @case ('activo') {
            @if (s.servidorListo()) { <b>Notificaciones activadas.</b> Llegan aunque la app esté cerrada. }
            @else { <b>Falta la clave en el servidor.</b> Por ahora los avisos solo se ven aquí. }
          }
          @case ('sin-permiso') { <b>Las notificaciones están apagadas.</b> Actívelas en Ajustes del celular, en Aplicaciones, BusMetrics. }
          @case ('pidiendo') { Activando las notificaciones… }
          @case ('error') { <b>No se pudieron activar.</b> Revise la conexión e intente de nuevo. }
          @case ('sin-configurar') { Los avisos se ven aquí. Las notificaciones de este celular todavía no están configuradas. }
          @default { Para que le lleguen con la app cerrada, entre desde la aplicación del celular. }
        }
      </p>
      @if (s.push() === 'sin-permiso' || s.push() === 'error') {
        <button type="button" (click)="s.activarPush()">Intentar de nuevo</button>
      } @else if (s.push() === 'activo') {
        <button type="button" (click)="probar()" [disabled]="probando()">{{ probando() ? 'Enviando…' : 'Enviar una de prueba' }}</button>
      }
      @if (resultado()) { <p class="resultado" role="status">{{ resultado() }}</p> }
    </div>

    @if (s.avisos(); as lista) {
      @if (lista.length === 0) {
        <p class="vacio">Todavía no hay avisos. Aquí aparecerán las fallas reportadas, los buses para el taller y los turnos.</p>
      }
      <ul>
        @for (a of lista; track a.id) {
          <li>
            <button type="button" class="aviso" [class.nuevo]="!a.leido" (click)="s.abrir(a)">
              <b>{{ a.titulo }}</b>
              <span>{{ a.cuerpo }}</span>
              <small>{{ a.fecha | date: 'd MMM, HH:mm' }}</small>
            </button>
          </li>
        }
      </ul>
    } @else {
      <p class="vacio">Cargando…</p>
    }
  `,
  styles: `
    :host { display: block; max-width: 720px; color: #1b2740; }
    .cab { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
    h1 { margin: 0; font-size: 1.6rem; color: #0B172D; }
    p { margin: 0; line-height: 1.45; }
    button { font: inherit; cursor: pointer; }
    .marcar { background: none; border: 0; min-height: 40px; padding: 0; color: #9d0c24; font-weight: 600; text-decoration: underline; }
    .estado { background: #EAF1FA; border-radius: 14px; padding: 14px 16px; margin-bottom: 16px; font-size: .95rem; }
    .estado.bien { background: #dcf3e3; }
    .estado button { margin-top: 10px; min-height: 42px; padding: 0 18px; border: 0; border-radius: 99px; background: #0B172D; color: #fff; font-weight: 600; }
    .estado button:disabled { opacity: .6; }
    .resultado { margin-top: 10px; font-weight: 600; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .aviso { position: relative; display: block; width: 100%; text-align: left; background: #fff; border: 1px solid #e2e6ee; border-radius: 14px; padding: 13px 16px; color: inherit; }
    .aviso.nuevo { border-color: #C8102E; padding-right: 34px; }
    .aviso.nuevo::after { content: ''; position: absolute; top: 18px; right: 15px; width: 10px; height: 10px; border-radius: 50%; background: #C8102E; }
    .aviso b, .aviso span, .aviso small { display: block; }
    .aviso b { color: #0B172D; }
    .aviso span { margin-top: 2px; line-height: 1.4; }
    .aviso small, .vacio { color: #5a6478; }
    .aviso small { margin-top: 5px; font-size: .84rem; }
  `,
})
export class ListaAvisosComponent implements OnInit {
  s = inject(AvisosService);
  probando = signal(false);
  resultado = signal('');

  ngOnInit() {
    this.s.cargar();
  }

  probar() {
    this.probando.set(true);
    this.resultado.set('');
    this.s.probar().subscribe({
      next: (r) => {
        this.probando.set(false);
        this.resultado.set(
          r.enviados ? 'Enviada. Debería llegarle en unos segundos.'
            : !r.servidorListo ? 'Falta la clave de Firebase en el servidor.'
            : 'No salió ninguna. Cierre sesión y vuelva a entrar para registrar este celular.',
        );
        this.s.cargar();
      },
      error: (e) => {
        this.probando.set(false);
        this.resultado.set(e?.error?.message ?? 'No se pudo enviar. Revise la conexión.');
      },
    });
  }
}
