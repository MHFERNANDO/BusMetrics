import { Routes } from '@angular/router';
import { soloChofer } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./paginas/login/login.page').then((m) => m.LoginPage) },
  { path: 'bus', canActivate: [soloChofer], loadComponent: () => import('./paginas/elegir-bus/elegir-bus.page').then((m) => m.ElegirBusPage) },
  { path: 'turno', canActivate: [soloChofer], loadComponent: () => import('./paginas/turno/turno.page').then((m) => m.TurnoPage) },
  { path: '', pathMatch: 'full', redirectTo: 'bus' },
  { path: '**', redirectTo: 'bus' },
];
