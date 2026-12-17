import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const soloChofer: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.usuario()?.rol === 'CHOFER' ? true : inject(Router).createUrlTree(['/login']);
};
