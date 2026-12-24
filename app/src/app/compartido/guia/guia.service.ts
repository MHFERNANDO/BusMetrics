import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth.service';
import { tutorialVisto } from '../tutorial/tutorial-visto';
import { Guia, GUIAS, PasoGuia } from './guias';

/** Lo que tarda como máximo una pantalla en mostrar sus datos antes de empezar la guía. */
const ESPERA_MS = 5000;

/** Primer elemento visible de un selector (Ionic deja en la página las pantallas anteriores, ocultas). */
export function visible(sel: string): HTMLElement | null {
  for (const e of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && !e.closest('.ion-page-hidden, [aria-hidden=true]')) return e;
  }
  return null;
}

@Injectable({ providedIn: 'root' })
export class GuiaService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private auth = inject(AuthService);

  private actual = signal<{ guia: Guia; pasos: PasoGuia[] } | null>(null);
  indice = signal(0);
  total = computed(() => this.actual()?.pasos.length ?? 0);
  paso = computed(() => this.actual()?.pasos[this.indice()] ?? null);

  private turno = 0;
  private pedida: { id: string; desde?: string } | null = null;

  constructor() {
    this.router.events.subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      const ruta = e.urlAfterRedirects.split(/[?#]/)[0];
      const abierta = this.actual();
      // Filtrar o abrir algo en la misma pantalla no corta la guía
      if (abierta?.guia.patron.test(ruta)) return;
      if (abierta) this.cerrar();
      void this.llegar(ruta);
    });
  }

  // ---------- Qué ya vio cada persona en este celular ----------

  private clave() {
    return `bm-guias-${this.auth.usuario()?.id ?? 0}`;
  }

  private leer(): { vistas: string[]; apagadas: boolean } {
    try {
      const d = JSON.parse(localStorage.getItem(this.clave()) ?? 'null');
      return { vistas: Array.isArray(d?.vistas) ? d.vistas : [], apagadas: d?.apagadas === true };
    } catch {
      return { vistas: [], apagadas: false };
    }
  }

  private guardar(d: { vistas: string[]; apagadas: boolean }) {
    try {
      localStorage.setItem(this.clave(), JSON.stringify(d));
    } catch {
      // Sin almacenamiento volverá a salir la próxima vez
    }
  }

  yaVista(id: string) {
    return this.leer().vistas.includes(id);
  }

  automaticas() {
    return !this.leer().apagadas;
  }

  ponerAutomaticas(si: boolean) {
    this.guardar({ vistas: this.leer().vistas, apagadas: !si });
  }

  // ---------- Abrir y recorrer ----------

  /** Al llegar a una pantalla: la guía que se pidió en la ayuda, o la suya si es la primera vez. */
  private async llegar(ruta: string) {
    const turno = ++this.turno;
    const u = this.auth.usuario();
    if (!u) return;
    const guia = GUIAS.find((g) => g.rol === u.rol && g.patron.test(ruta));
    const pedida = this.pedida;
    this.pedida = null;
    if (!guia) return;
    const esPedida = pedida?.id === guia.id;
    if (!esPedida && (!tutorialVisto(u.id) || !this.automaticas() || this.yaVista(guia.id))) return;

    // Espera a que carguen los datos y a que termine la transición
    await this.pausa(esPedida ? 450 : 900);
    const desde = esPedida && pedida?.desde ? guia.pasos.findIndex((p) => p.id === pedida.desde) : 0;
    const candidatos = guia.pasos.slice(Math.max(0, desde));
    const limite = Date.now() + ESPERA_MS;
    while (turno === this.turno && !visible(candidatos[0].sel) && Date.now() < limite) await this.pausa(150);
    if (turno !== this.turno) return;
    const pasos = candidatos.filter((p) => visible(p.sel));
    if (!pasos.length) return;
    this.indice.set(0);
    this.actual.set({ guia, pasos });
  }

  private pausa(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  /** Desde la ayuda. Devuelve un mensaje si todavía no se puede mostrar. */
  async pedir(id: string, desde?: string): Promise<string | null> {
    const guia = GUIAS.find((g) => g.id === id);
    if (!guia) return null;
    let ruta = guia.ruta;
    try {
      if (ruta.includes(':bus')) {
        const f = await firstValueFrom(this.http.get<{ buses: { id: number }[] }>(`${environment.apiUrl}/admin/flota`));
        if (!f.buses.length) return 'Primero agregue un bus. Toque "Agregar un bus" y le explicamos cómo.';
        ruta = ruta.replace(':bus', String(f.buses[0].id));
      }
      if (id === 'turno') {
        const { turno } = await firstValueFrom(this.http.get<{ turno: unknown }>(`${environment.apiUrl}/chofer/turno`));
        if (!turno) return 'Eso se ve durante el turno. Empieza uno y la guía te sale sola.';
      }
    } catch {
      return 'No hay conexión con el servidor. Intente de nuevo.';
    }
    this.pedida = { id, desde };
    await this.router.navigateByUrl(ruta);
    return null;
  }

  siguiente() {
    if (this.indice() + 1 < this.total()) this.indice.update((i) => i + 1);
    else this.cerrar();
  }

  atras() {
    if (this.indice() > 0) this.indice.update((i) => i - 1);
  }

  cerrar() {
    const a = this.actual();
    if (!a) return;
    const d = this.leer();
    if (!d.vistas.includes(a.guia.id)) this.guardar({ ...d, vistas: [...d.vistas, a.guia.id] });
    this.actual.set(null);
  }

  noMostrarMas() {
    this.cerrar();
    this.ponerAutomaticas(false);
  }
}
