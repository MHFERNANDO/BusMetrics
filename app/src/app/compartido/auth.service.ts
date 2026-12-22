import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { DatosRegistro, Rol, Sesion } from './modelos';

const CLAVE = 'bm-sesion';

/** Pantalla de inicio de cada rol: el propietario va al panel y el chofer a elegir su bus. */
export const INICIO: Record<Rol, string> = { ADMIN: '/panel', CHOFER: '/bus' };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private sesion = signal<Sesion | null>(this.leer());

  usuario = computed(() => this.sesion()?.usuario ?? null);
  token = computed(() => this.sesion()?.token ?? null);
  inicio = computed(() => {
    const rol = this.usuario()?.rol;
    return rol ? INICIO[rol] : '/login';
  });

  login(email: string, password: string) {
    return this.http
      .post<Sesion>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(tap((s) => this.guardar(s)));
  }

  registro(datos: DatosRegistro) {
    return this.http
      .post<Sesion>(`${environment.apiUrl}/auth/registro`, datos)
      .pipe(tap((s) => this.guardar(s)));
  }

  salir() {
    localStorage.removeItem(CLAVE);
    this.sesion.set(null);
    this.router.navigate(['/login'], { replaceUrl: true });
  }

  private guardar(s: Sesion) {
    localStorage.setItem(CLAVE, JSON.stringify(s));
    this.sesion.set(s);
  }

  private leer(): Sesion | null {
    try {
      return JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    } catch {
      return null;
    }
  }
}
