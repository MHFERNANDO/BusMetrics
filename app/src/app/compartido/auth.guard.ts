import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Rol } from './modelos';
import { AuthService } from './auth.service';

/** Deja pasar solo a ese rol; a los demás los manda a su propia pantalla de inicio. */
function soloRol(rol: Rol): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    return auth.usuario()?.rol === rol ? true : inject(Router).parseUrl(auth.inicio());
  };
}

export const soloAdmin = soloRol('ADMIN');
export const soloChofer = soloRol('CHOFER');

/** Cualquier usuario que haya iniciado sesión. */
export const conSesion: CanActivateFn = () => (inject(AuthService).usuario() ? true : inject(Router).parseUrl('/login'));

/** Login y registro: si ya hay sesión, va directo a su pantalla. */
export const soloInvitado: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.usuario() ? inject(Router).parseUrl(auth.inicio()) : true;
};

/** La raíz redirige según quién entró. */
export const inicioPorRol: CanActivateFn = () => inject(Router).parseUrl(inject(AuthService).inicio());
