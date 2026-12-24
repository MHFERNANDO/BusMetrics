import { Routes } from '@angular/router';
import { tutorialPrimero } from './compartido/tutorial/tutorial-visto';
import { rutasTecnicas } from '../environments/rutas-tecnicas';
import { conSesion, inicioPorRol, soloAdmin, soloChofer, soloInvitado } from './compartido/auth.guard';

/**
 * Una sola app para todos. Después del login cada usuario va a su interfaz:
 * el propietario (ADMIN) al panel y el chofer a elegir su bus.
 */
export const routes: Routes = [
  // Público
  { path: 'login', canActivate: [soloInvitado], loadComponent: () => import('./cuenta/login.page').then((m) => m.LoginPage) },
  { path: 'registro', canActivate: [soloInvitado], loadComponent: () => import('./cuenta/registro.page').then((m) => m.RegistroPage) },

  // Tutorial interactivo: sale solo la primera vez y queda en el menú
  { path: 'tutorial', canActivate: [conSesion], loadComponent: () => import('./compartido/tutorial/tutorial.page').then((m) => m.TutorialPage) },

  // Chofer
  { path: 'bus', canActivate: [soloChofer, tutorialPrimero], loadComponent: () => import('./chofer/paginas/elegir-bus/elegir-bus.page').then((m) => m.ElegirBusPage) },
  { path: 'turno', canActivate: [soloChofer], loadComponent: () => import('./chofer/paginas/turno/turno.page').then((m) => m.TurnoPage) },

  { path: 'ayuda', canActivate: [soloChofer], loadComponent: () => import('./chofer/paginas/ayuda/ayuda.page').then((m) => m.AyudaChoferPage) },
  { path: 'avisos', canActivate: [soloChofer], loadComponent: () => import('./chofer/paginas/avisos/avisos.page').then((m) => m.AvisosChoferPage) },

  // Propietario
  {
    path: 'panel',
    canActivate: [soloAdmin, tutorialPrimero],
    loadComponent: () => import('./panel/paginas/layout/layout.component').then((m) => m.LayoutComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'flota' },
      { path: 'flota', loadComponent: () => import('./panel/paginas/flota/flota.component').then((m) => m.FlotaComponent) },
      { path: 'turnos', loadComponent: () => import('./panel/paginas/turnos/turnos.component').then((m) => m.TurnosComponent) },
      { path: 'buses/nuevo', loadComponent: () => import('./panel/paginas/bus-nuevo/bus-nuevo.component').then((m) => m.BusNuevoComponent) },
      { path: 'buses/:id', loadComponent: () => import('./panel/paginas/bus-detalle/bus-detalle.component').then((m) => m.BusDetalleComponent) },
      { path: 'mantenimientos', loadComponent: () => import('./panel/paginas/mantenimientos/mantenimientos.component').then((m) => m.MantenimientosComponent) },
      { path: 'duracion', loadComponent: () => import('./panel/paginas/duracion/duracion.component').then((m) => m.DuracionComponent) },
      { path: 'modelo', redirectTo: 'duracion' },
      ...rutasTecnicas,
      { path: 'reportes', loadComponent: () => import('./panel/paginas/reportes/reportes.component').then((m) => m.ReportesComponent) },
      { path: 'tutorial', loadComponent: () => import('./compartido/guia/ayuda.component').then((m) => m.AyudaComponent) },
      { path: 'avisos', loadComponent: () => import('./compartido/avisos/lista-avisos.component').then((m) => m.ListaAvisosComponent) },
      { path: 'choferes', loadComponent: () => import('./panel/paginas/choferes/choferes.component').then((m) => m.ChoferesComponent) },
      { path: 'plan', loadComponent: () => import('./panel/paginas/plan/plan.component').then((m) => m.PlanComponent) },
    ],
  },

  // Ficha imprimible (fuera del menú del panel para que salga limpia en el PDF)
  { path: 'ficha', canActivate: [soloAdmin], loadComponent: () => import('./panel/paginas/ficha/ficha.component').then((m) => m.FichaComponent) },

  { path: '', pathMatch: 'full', canActivate: [inicioPorRol], children: [] },
  { path: '**', redirectTo: '' },
];
