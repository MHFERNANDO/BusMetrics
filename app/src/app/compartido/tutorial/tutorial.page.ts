import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, ViewWillEnter } from '@ionic/angular/standalone';
import { AuthService } from '../auth.service';
import { marcarTutorialVisto } from './tutorial-visto';

interface Paso {
  id: string;
  titulo: string;
  /** Qué tiene que hacer la persona. */
  texto: string;
  /** Lo que aprendió, cuando lo hace bien. */
  listo?: string;
}

const PROPIETARIO: Paso[] = [
  { id: 'intro', titulo: 'Bienvenido a BusMetrics', texto: 'Aprenda lo principal en un minuto. Todo es de práctica: toque sin miedo.' },
  { id: 'aviso', titulo: 'Le llega un aviso', texto: 'Un conductor acaba de reportar algo. Toque el aviso.', listo: 'Así le avisa BusMetrics cuando un bus necesita su atención.' },
  { id: 'flota', titulo: 'Rojo es urgente', texto: 'Verde va bien, amarillo hay que programar. Toque el bus que debe ir al taller.', listo: 'Con una mirada ya sabe cuál bus mandar.' },
  { id: 'arreglo', titulo: 'Registre el arreglo', texto: 'El mecánico ya cambió las zapatas. Toque el botón y mire qué pasa.', listo: 'El riesgo vuelve a cero, y BusMetrics recuerda cuánto duró la pieza.' },
  { id: 'mes', titulo: 'Vea en qué se gasta', texto: 'Toque diciembre para ver qué se hizo.', listo: 'También puede comparar talleres, repuestos y proveedores.' },
  { id: 'fin', titulo: 'Ya sabe lo principal', texto: '¿Por dónde quiere empezar?' },
];

const CONDUCTOR: Paso[] = [
  { id: 'intro', titulo: 'Bienvenido a BusMetrics', texto: 'Aprende a usar la app en un minuto. Todo es de práctica: toca sin miedo.' },
  { id: 'empezar', titulo: 'Empieza tu turno', texto: 'Ya estás en el bus. Toca el botón rojo.', listo: 'Desde aquí la app cuenta los kilómetros sola.' },
  { id: 'manejar', titulo: 'Maneja como siempre', texto: 'Arrastra el bus hasta la última parada.', listo: 'Deja la app abierta y la pantalla encendida para que siga contando.' },
  { id: 'reportar', titulo: '¿Algo raro? Avisa', texto: 'El bus vibra cuando frenas. Toca el botón que corresponde.', listo: 'Listo, al dueño ya le llegó el aviso. Repórtalo solo con el bus detenido.' },
  { id: 'cerrar', titulo: 'Cierra el turno', texto: 'Escribe los kilómetros que marca el tablero.', listo: 'Con ese número se corrige lo que contó el GPS.' },
  { id: 'fin', titulo: '¡Eso es todo!', texto: 'Ya puedes empezar tu primer turno.' },
];

const KM_TABLERO = 14512;

@Component({
  selector: 'bm-tutorial',
  imports: [IonContent, DecimalPipe, NgTemplateOutlet],
  templateUrl: './tutorial.page.html',
  styleUrl: './tutorial.page.css',
})
export class TutorialPage implements ViewWillEnter {
  auth = inject(AuthService);
  private router = inject(Router);
  private titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  esPropietario = computed(() => this.auth.usuario()?.rol === 'ADMIN');
  pasos = computed(() => (this.esPropietario() ? PROPIETARIO : CONDUCTOR));
  indice = signal(0);
  paso = computed(() => this.pasos()[this.indice()]);
  /** Los pasos de práctica, sin la bienvenida ni el final (para la barra de avance). */
  practica = computed(() => this.pasos().slice(1, -1));

  hecho = signal(false);
  pista = signal('');
  /** Cambia en cada error para repetir la sacudida. */
  sacudida = signal(0);
  avance = signal(0);
  tablero = signal('');
  kmTablero = KM_TABLERO;

  ionViewWillEnter() {
    this.ir(0);
  }

  private ir(i: number) {
    this.indice.set(i);
    this.hecho.set(false);
    this.pista.set('');
    this.avance.set(0);
    this.tablero.set('');
    // El lector de pantalla anuncia el paso nuevo
    setTimeout(() => this.titulo()?.nativeElement.focus({ preventScroll: true }));
  }

  siguiente() {
    if (this.indice() < this.pasos().length - 1) this.ir(this.indice() + 1);
  }

  atras() {
    if (this.indice() > 0) this.ir(this.indice() - 1);
  }

  bien() {
    this.pista.set('');
    this.hecho.set(true);
  }

  mal(pista: string) {
    if (this.hecho()) return;
    this.pista.set(pista);
    this.sacudida.update((n) => n + 1);
  }

  mover(valor: string) {
    if (this.hecho()) return;
    this.avance.set(Number(valor));
    if (this.avance() >= 97) {
      this.avance.set(100);
      this.bien();
    }
  }

  cerrarTurno() {
    const km = Number(this.tablero().replace(/\D/g, ''));
    if (km === KM_TABLERO) this.bien();
    else this.mal(this.tablero() ? 'Revisa el número: el tablero marca 14.512.' : 'Escribe primero el número del tablero.');
  }

  salir(ruta = this.auth.inicio()) {
    const u = this.auth.usuario();
    if (u) marcarTutorialVisto(u.id);
    this.router.navigateByUrl(ruta, { replaceUrl: true });
  }
}
