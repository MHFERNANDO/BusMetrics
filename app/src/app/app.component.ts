import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { GuiaComponent } from './compartido/guia/guia.component';
import { AvisosService } from './compartido/avisos/avisos.service';

@Component({
  selector: 'bm-root',
  imports: [IonApp, IonRouterOutlet, GuiaComponent],
  template: '<ion-app><ion-router-outlet /></ion-app><bm-guia />',
})
export class AppComponent {
  // Se crea con la app para recibir avisos en cualquier pantalla
  private avisos = inject(AvisosService);
}
