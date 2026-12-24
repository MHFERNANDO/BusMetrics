import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth.service';

export interface Aviso {
  id: number;
  tipo: 'REPORTE' | 'ESTADO_BUS' | 'TURNO' | 'PRUEBA';
  titulo: string;
  cuerpo: string;
  ruta: string | null;
  leido: boolean;
  fecha: string;
}

interface Respuesta {
  avisos: Aviso[];
  sinLeer: number;
  celulares: number;
  servidorListo: boolean;
}

/** Lo que usamos de @capacitor/push-notifications. */
interface Push {
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  createChannel(c: { id: string; name: string; description?: string; importance?: number; visibility?: number; vibration?: boolean }): Promise<void>;
  addListener(evento: string, f: (d: any) => void): Promise<PluginListenerHandle>;
}
const PushNotifications = registerPlugin<Push>('PushNotifications');

/** 'web': en el navegador solo hay campanita. 'sin-configurar': falta el proyecto de Firebase. */
export type EstadoPush = 'web' | 'sin-configurar' | 'pidiendo' | 'activo' | 'sin-permiso' | 'error';

const API = environment.apiUrl + '/avisos';
const CADA_MS = 30_000;
const CLAVE_TOKEN = 'bm-push';

@Injectable({ providedIn: 'root' })
export class AvisosService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private router = inject(Router);

  private datos = signal<Respuesta | null>(null);
  avisos = computed(() => this.datos()?.avisos ?? null);
  sinLeer = computed(() => this.datos()?.sinLeer ?? 0);
  servidorListo = computed(() => this.datos()?.servidorListo ?? false);
  push = signal<EstadoPush>('web');

  private reloj?: ReturnType<typeof setInterval>;
  private escuchando = false;

  constructor() {
    // Arranca al iniciar sesión y se detiene al salir
    effect(() => {
      const id = this.auth.usuario()?.id ?? null;
      untracked(() => (id ? this.empezar() : this.terminar()));
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.auth.usuario()) this.cargar();
    });
  }

  cargar() {
    this.http.get<Respuesta>(API).subscribe({ next: (r) => this.datos.set(r), error: () => {} });
  }

  marcarTodos() {
    if (!this.sinLeer()) return;
    this.http.patch(`${API}/leidos`, {}).subscribe({
      next: () => this.datos.update((d) => d && { ...d, sinLeer: 0, avisos: d.avisos.map((a) => ({ ...a, leido: true })) }),
      error: () => {},
    });
  }

  abrir(a: Aviso) {
    if (!a.leido) this.http.patch(`${API}/${a.id}/leido`, {}).subscribe({ next: () => this.cargar(), error: () => {} });
    this.ir(a.ruta);
  }

  probar() {
    return this.http.post<{ enviados: number; celulares: number; servidorListo: boolean }>(`${API}/prueba`, {});
  }

  private ir(ruta: string | null | undefined) {
    // La ruta viene del servidor: solo se aceptan pantallas de la app
    if (ruta && /^\/(panel|bus|turno)(\/|$)/.test(ruta)) this.router.navigateByUrl(ruta);
  }

  private empezar() {
    this.cargar();
    clearInterval(this.reloj);
    this.reloj = setInterval(() => !document.hidden && this.cargar(), CADA_MS);
    this.activarPush();
  }

  private terminar() {
    clearInterval(this.reloj);
    this.datos.set(null);
    // Este celular deja de recibir los avisos de quien cerró sesión
    const token = localStorage.getItem(CLAVE_TOKEN);
    if (!token) return;
    localStorage.removeItem(CLAVE_TOKEN);
    this.http.post(`${API}/dispositivo/quitar`, { token }).subscribe({ error: () => {} });
  }

  /** Pide permiso y registra el celular. Sin google-services.json, registrar cerraría la app: por eso environment.push. */
  async activarPush() {
    if (!Capacitor.isNativePlatform()) return this.push.set('web');
    if (!environment.push || !Capacitor.isPluginAvailable('PushNotifications')) return this.push.set('sin-configurar');
    this.push.set('pidiendo');
    try {
      await this.escuchar();
      const { receive } = await PushNotifications.requestPermissions();
      if (receive !== 'granted') return this.push.set('sin-permiso');
      await PushNotifications.createChannel({
        id: 'avisos', name: 'Avisos de BusMetrics', description: 'Fallas reportadas, buses para el taller y turnos',
        importance: 4, visibility: 1, vibration: true,
      });
      await PushNotifications.register();
    } catch {
      this.push.set('error');
    }
  }

  private async escuchar() {
    if (this.escuchando) return;
    this.escuchando = true;
    await PushNotifications.addListener('registration', ({ value }: { value: string }) => {
      if (!this.auth.usuario()) return;
      localStorage.setItem(CLAVE_TOKEN, value);
      this.http.post(`${API}/dispositivo`, { token: value }).subscribe({
        next: () => this.push.set('activo'),
        error: () => this.push.set('error'),
      });
    });
    await PushNotifications.addListener('registrationError', () => this.push.set('error'));
    await PushNotifications.addListener('pushNotificationReceived', () => this.cargar());
    await PushNotifications.addListener('pushNotificationActionPerformed', (e) => {
      this.cargar();
      this.ir(e?.notification?.data?.ruta);
    });
  }
}
