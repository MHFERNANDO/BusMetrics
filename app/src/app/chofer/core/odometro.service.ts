import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Geolocation, Position } from '@capacitor/geolocation';
import { ApiService } from './api.service';

const PRECISION_MAX_M = 50;     // Tolerancia un poco mayor para interiores/valles en Cuenca
const MOVIMIENTO_MIN_M = 10;    // Mínimo para contar; con mala señal se exige más (ver alLeer)
const VELOCIDAD_MAX_KMH = 120;  // Descarta saltos imposibles
const ENVIAR_CADA_KM = 0.05;   // Cada 50 metros
const ENVIAR_CADA_MS = 10_000; // Cada 10 segundos

const CLAVE_PENDIENTE = 'bm-km-pendiente';

export type EstadoGps = 'apagado' | 'buscando' | 'activo' | 'sin-permiso' | 'error';

interface Punto {
  lat: number;
  lng: number;
  t: number;
}

interface PendienteGuardado {
  turnoId: number;
  km: number;
  lat?: number;
  lng?: number;
}

@Injectable({ providedIn: 'root' })
export class OdometroService {
  private api = inject(ApiService);

  estado = signal<EstadoGps>('apagado');
  kmTurno = signal(0);
  sinConexion = signal(false);
  /** Última coordenada válida para mostrarla o auditarla */
  ultimaCoord = signal<{ lat: number; lng: number } | null>(null);

  private turnoId: number | null = null;
  private watchId: string | null = null;
  private ultimo: Punto | null = null;
  private pendiente = 0;
  private enviando = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private listenerOnline = () => this.enviar();

  async iniciar(turnoId: number, kmConfirmados: number) {
    await this.detener();
    this.turnoId = turnoId;

    const guardado = this.leerPendiente(turnoId);
    this.pendiente = guardado.km;
    if (guardado.lat != null && guardado.lng != null) {
      this.ultimaCoord.set({ lat: guardado.lat, lng: guardado.lng });
    }
    this.kmTurno.set(kmConfirmados + this.pendiente);

    window.addEventListener('online', this.listenerOnline);
    await this.iniciarGps();
    // El sistema suelta la pantalla al cambiar de app; se vuelve a pedir al regresar
    document.addEventListener('visibilitychange', this.pedirPantalla);
    this.pedirPantalla();
    this.timer = setInterval(() => this.enviar(), ENVIAR_CADA_MS);
  }

  async reintentarGps() {
    if (this.watchId) {
      await Geolocation.clearWatch({ id: this.watchId });
      this.watchId = null;
    }
    await this.iniciarGps();
  }

  private async iniciarGps() {
    this.estado.set('buscando');
    try {
      const permiso = await Geolocation.requestPermissions();
      if (permiso.location === 'denied') {
        this.estado.set('sin-permiso');
        return;
      }
    } catch {
      // En navegador web, requestPermissions no está implementado; el navegador pregunta al usar watchPosition
    }

    try {
      // Lectura inicial rápida para activar la ubicación de inmediato
      const inicial = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 10_000,
      }).catch(() => null);
      if (inicial) this.alLeer(inicial);

      this.watchId = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 5_000 },
        (pos, err) => (err ? this.alFallar(err) : pos && this.alLeer(pos)),
      );
    } catch (e) {
      this.alFallar(e);
    }
  }

  async detener() {
    window.removeEventListener('online', this.listenerOnline);
    document.removeEventListener('visibilitychange', this.pedirPantalla);
    this.pantalla?.release().catch(() => {});
    this.pantalla = null;
    if (this.watchId) {
      await Geolocation.clearWatch({ id: this.watchId });
      this.watchId = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.ultimo = null;
    while (this.enviando) await new Promise((r) => setTimeout(r, 100));
    await this.enviar();
    this.estado.set('apagado');
  }

  /** Km que el servidor ya recibió (sin los que faltan por enviar). */
  kmConfirmados() {
    return Math.max(0, this.kmTurno() - this.pendiente);
  }

  /** Mantiene la pantalla encendida durante el turno: con la pantalla apagada el GPS deja de leer. */
  private pantalla: { release(): Promise<void> } | null = null;
  private pedirPantalla = async () => {
    if (document.hidden || !this.watchId) return;
    try {
      this.pantalla = await (navigator as any).wakeLock?.request('screen') ?? null;
    } catch {
      // Sin soporte o con ahorro de batería: el chofer tendrá que mantenerla encendida
    }
  };

  olvidarTurno() {
    this.turnoId = null;
    this.pendiente = 0;
    this.kmTurno.set(0);
    this.ultimaCoord.set(null);
    localStorage.removeItem(CLAVE_PENDIENTE);
  }

  /** Prueba en escritorio: envía coordenadas actuales o unas de referencia en Cuenca */
  simular(km: number) {
    const coord = this.ultimaCoord() ?? { lat: -2.900128, lng: -79.005896 };
    this.ultimaCoord.set(coord);
    this.acumular(km, true);
  }

  private alLeer(pos: Position) {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;

    // Siempre activamos el estado y mostramos la coordenada si llega una lectura válida
    this.estado.set('activo');
    this.ultimaCoord.set({ lat, lng });

    // Solo sumamos distancia al odómetro si la precisión es buena (evita saltos en interiores/PC)
    if (accuracy > PRECISION_MAX_M) return;

    const ahora: Punto = { lat, lng, t: pos.timestamp };
    if (!this.ultimo) {
      this.ultimo = ahora;
      return;
    }

    const metros = distanciaMetros(this.ultimo, ahora);
    // Un movimiento menor que el error de la lectura puede ser ruido con el bus parado: se espera
    // sin mover el punto anterior, así el tramo no se pierde cuando el bus sí avanza.
    if (metros < Math.max(MOVIMIENTO_MIN_M, accuracy)) return;

    const horas = (ahora.t - this.ultimo.t) / 3_600_000;
    const kmh = horas > 0 ? metros / 1000 / horas : Infinity;
    this.ultimo = ahora;
    if (kmh > VELOCIDAD_MAX_KMH) return;

    this.acumular(metros / 1000);
  }


  private acumular(km: number, forzarEnvio = false) {
    this.pendiente += km;
    this.kmTurno.update((k) => k + km);
    this.guardarPendiente();
    if (forzarEnvio || this.pendiente >= ENVIAR_CADA_KM) {
      this.enviar();
    }
  }

  private async enviar(): Promise<void> {
    if (this.enviando || !this.turnoId || this.pendiente < 0.001) return;
    this.enviando = true;
    try {
      const coord = this.ultimaCoord();
      while (this.turnoId && this.pendiente >= 0.001) {
        const km = Math.min(this.pendiente, 5);
        await firstValueFrom(
          this.api.sumarKm(
            this.turnoId,
            Number(km.toFixed(3)),
            coord?.lat,
            coord?.lng,
          ),
        );
        this.pendiente = Math.max(0, this.pendiente - km);
        this.guardarPendiente();
        this.sinConexion.set(false);
      }
    } catch {
      this.sinConexion.set(true);
    } finally {
      this.enviando = false;
    }
  }

  private alFallar(err: any) {
    const msg = String(err?.message ?? err).toLowerCase();
    this.estado.set(msg.includes('denied') || msg.includes('permission') ? 'sin-permiso' : 'error');
  }

  private guardarPendiente() {
    const coord = this.ultimaCoord();
    const data: PendienteGuardado = {
      turnoId: this.turnoId!,
      km: this.pendiente,
      lat: coord?.lat,
      lng: coord?.lng,
    };
    localStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(data));
  }

  private leerPendiente(turnoId: number): PendienteGuardado {
    try {
      const p = JSON.parse(localStorage.getItem(CLAVE_PENDIENTE) ?? 'null');
      return p?.turnoId === turnoId ? { turnoId, km: Number(p.km) || 0, lat: p.lat, lng: p.lng } : { turnoId, km: 0 };
    } catch {
      return { turnoId, km: 0 };
    }
  }
}

export function distanciaMetros(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
