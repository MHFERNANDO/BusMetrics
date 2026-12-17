import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const soloAdmin: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.usuario()?.rol === 'ADMIN' ? true : inject(Router).createUrlTree(['/login']);
};
