import { Routes } from '@angular/router';

/**
 * Pantallas del equipo, solo en desarrollo. Al compilar para publicar o para el celular,
 * angular.json cambia este archivo por rutas-tecnicas.prod.ts y las fórmulas no viajan en la app.
 */
export const rutasTecnicas: Routes = [
  { path: 'tecnico', loadComponent: () => import('../app/panel/paginas/tecnico/tecnico.component').then((m) => m.TecnicoComponent) },
];
