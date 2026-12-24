import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { AvisosService } from './compartido/avisos/avisos.service';

@Component({
  selector: 'bm-root',
  imports: [IonApp, IonRouterOutlet],
  template: '<ion-app><ion-router-outlet /></ion-app>',
})
export class AppComponent {
  // Se crea con la app para recibir avisos en cualquier pantalla
  private avisos = inject(AvisosService);
}
