import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Geolocation, Position } from '@capacitor/geolocation';
import { ApiService } from './api.service';

/**
 * Odómetro por GPS.
 * - Suma la distancia entre lecturas del GPS (fórmula de Haversine).
 * - Descarta lecturas imprecisas, el "temblor" del GPS parado y saltos imposibles.
 * - Envía los km al servidor cada 30 s o cada 200 m. Si no hay internet,
 *   los guarda en el celular y los manda cuando vuelve la conexión.
 */

const PRECISION_MAX_M = 35;     // Lecturas con más error que esto se ignoran
const MOVIMIENTO_MIN_M = 10;    // Menos de esto se considera ruido del GPS
const VELOCIDAD_MAX_KMH = 120;  // Un bus urbano no va más rápido; si "salta", es error
const ENVIAR_CADA_KM = 0.2;
const ENVIAR_CADA_MS = 30_000;
const CLAVE_PENDIENTE = 'bm-km-pendiente';

export type EstadoGps = 'apagado' | 'buscando' | 'activo' | 'sin-permiso' | 'error';

interface Punto {
  lat: number;
  lng: number;
  t: number;
}

@Injectable({ providedIn: 'root' })
export class OdometroService {
  private api = inject(ApiService);

  estado = signal<EstadoGps>('apagado');
  /** Km del turno confirmados por el servidor + los que faltan enviar. */
  kmTurno = signal(0);
  sinConexion = signal(false);

  private turnoId: number | null = null;
  private watchId: string | null = null;
  private ultimo: Punto | null = null;
  private pendiente = 0;
  private enviando = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  async iniciar(turnoId: number, kmConfirmados: number) {
    await this.detener();
    this.turnoId = turnoId;
    this.pendiente = this.leerPendiente(turnoId);
    this.kmTurno.set(kmConfirmados + this.pendiente);
    this.estado.set('buscando');

    try {
      const permiso = await Geolocation.requestPermissions();
      if (permiso.location === 'denied') {
        this.estado.set('sin-permiso');
        return;
      }
    } catch {
      // En el navegador requestPermissions no existe; el propio navegador pregunta
    }

    try {
      this.watchId = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 5_000 },
        (pos, err) => (err ? this.alFallar(err) : pos && this.alLeer(pos)),
      );
    } catch (e) {
      this.alFallar(e);
    }
    this.timer = setInterval(() => this.enviar(), ENVIAR_CADA_MS);
  }

  async detener() {
    if (this.watchId) await Geolocation.clearWatch({ id: this.watchId });
    if (this.timer) clearInterval(this.timer);
    this.watchId = null;
    this.timer = null;
    this.ultimo = null;
    while (this.enviando) await new Promise((r) => setTimeout(r, 100));
    await this.enviar(); // Manda lo que quedó pendiente antes de apagar
    this.estado.set('apagado');
  }

  /** Al cerrar el turno: ya no hay nada más que enviar a ese turno. */
  olvidarTurno() {
    this.turnoId = null;
    this.pendiente = 0;
    this.kmTurno.set(0);
    localStorage.removeItem(CLAVE_PENDIENTE);
  }

  /** Para probar en la computadora sin moverse. */
  simular(km: number) {
    this.acumular(km);
  }

  private alLeer(pos: Position) {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    if (accuracy > PRECISION_MAX_M) return;
    this.estado.set('activo');

    const ahora: Punto = { lat, lng, t: pos.timestamp };
    if (!this.ultimo) {
      this.ultimo = ahora;
      return;
    }
    const metros = distanciaMetros(this.ultimo, ahora);
    if (metros < MOVIMIENTO_MIN_M) return; // Esperamos a que se mueva de verdad

    const horas = (ahora.t - this.ultimo.t) / 3_600_000;
    const kmh = horas > 0 ? metros / 1000 / horas : Infinity;
    this.ultimo = ahora;
    if (kmh > VELOCIDAD_MAX_KMH) return; // Salto del GPS, no lo contamos

    this.acumular(metros / 1000, lat, lng);
  }

  private acumular(km: number, lat?: number, lng?: number) {
    this.pendiente += km;
    this.kmTurno.update((k) => k + km);
    this.guardarPendiente();
    if (this.pendiente >= ENVIAR_CADA_KM) this.enviar(lat, lng);
  }

  private async enviar(lat?: number, lng?: number): Promise<void> {
    if (this.enviando || !this.turnoId || this.pendiente < 0.001) return;
    this.enviando = true;
    try {
      // El servidor acepta máximo 5 km por envío
      while (this.turnoId && this.pendiente >= 0.001) {
        const km = Math.min(this.pendiente, 5);
        await firstValueFrom(this.api.sumarKm(this.turnoId, Number(km.toFixed(3)), lat, lng));
        this.pendiente = Math.max(0, this.pendiente - km);
        this.guardarPendiente();
        this.sinConexion.set(false);
      }
    } catch {
      // Sin internet: los km quedan guardados y se reintenta en el próximo ciclo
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
    localStorage.setItem(CLAVE_PENDIENTE, JSON.stringify({ turnoId: this.turnoId, km: this.pendiente }));
  }

  private leerPendiente(turnoId: number): number {
    try {
      const p = JSON.parse(localStorage.getItem(CLAVE_PENDIENTE) ?? 'null');
      return p?.turnoId === turnoId ? Number(p.km) || 0 : 0;
    } catch {
      return 0;
    }
  }
}

/** Distancia en metros entre dos coordenadas (Haversine). */
export function distanciaMetros(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
