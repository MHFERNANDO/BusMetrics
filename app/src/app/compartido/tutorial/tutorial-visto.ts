import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth.service';

/** Se guarda por persona y por celular. En memoria también, por si el navegador no deja guardar. */
const enMemoria = new Set<number>();
const clave = (id: number) => `bm-tutorial-${id}`;

export function tutorialVisto(id: number): boolean {
  if (enMemoria.has(id)) return true;
  try {
    return localStorage.getItem(clave(id)) === '1';
  } catch {
    return false;
  }
}

export function marcarTutorialVisto(id: number) {
  enMemoria.add(id);
  try {
    localStorage.setItem(clave(id), '1');
  } catch {
    // Sin almacenamiento: queda en memoria hasta cerrar la app
  }
}

/** La primera vez que alguien entra, pasa antes por el tutorial. */
export const tutorialPrimero: CanActivateFn = () => {
  const u = inject(AuthService).usuario();
  return !u || tutorialVisto(u.id) ? true : inject(Router).parseUrl('/tutorial');
};
