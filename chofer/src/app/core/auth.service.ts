import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { Usuario } from './modelos';

const CLAVE = 'bm-chofer-sesion';

interface Sesion {
  token: string;
  usuario: Usuario;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private sesion = signal<Sesion | null>(this.leer());

  usuario = computed(() => this.sesion()?.usuario ?? null);
  token = computed(() => this.sesion()?.token ?? null);

  login(email: string, password: string) {
    return this.http.post<Sesion>(`${environment.apiUrl}/auth/login`, { email, password }).pipe(
      tap((s) => {
        if (s.usuario.rol !== 'CHOFER') throw { error: { message: 'Esta cuenta es de administrador. Entre desde el panel web.' } };
        localStorage.setItem(CLAVE, JSON.stringify(s));
        this.sesion.set(s);
      }),
    );
  }

  salir() {
    localStorage.removeItem(CLAVE);
    this.sesion.set(null);
    this.router.navigate(['/login']);
  }

  private leer(): Sesion | null {
    try {
      return JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    } catch {
      return null;
    }
  }
}
