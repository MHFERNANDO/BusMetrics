import { Routes } from '@angular/router';
import { soloAdmin } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./paginas/login/login.component').then((m) => m.LoginComponent) },
  {
    path: '',
    canActivate: [soloAdmin],
    loadComponent: () => import('./paginas/layout/layout.component').then((m) => m.LayoutComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'flota' },
      { path: 'flota', loadComponent: () => import('./paginas/flota/flota.component').then((m) => m.FlotaComponent) },
      { path: 'buses/nuevo', loadComponent: () => import('./paginas/bus-nuevo/bus-nuevo.component').then((m) => m.BusNuevoComponent) },
      { path: 'buses/:id', loadComponent: () => import('./paginas/bus-detalle/bus-detalle.component').then((m) => m.BusDetalleComponent) },
      { path: 'reportes', loadComponent: () => import('./paginas/reportes/reportes.component').then((m) => m.ReportesComponent) },
      { path: 'choferes', loadComponent: () => import('./paginas/choferes/choferes.component').then((m) => m.ChoferesComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
