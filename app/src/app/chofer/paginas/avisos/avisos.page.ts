import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonToolbar } from '@ionic/angular/standalone';
import { ListaAvisosComponent } from '../../../compartido/avisos/lista-avisos.component';

@Component({
  selector: 'bm-avisos-chofer',
  imports: [IonHeader, IonToolbar, IonContent, RouterLink, ListaAvisosComponent],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar><a class="volver" routerLink="/bus">← Volver a mis turnos</a></ion-toolbar>
    </ion-header>
    <ion-content><div class="contenedor"><bm-lista-avisos /></div></ion-content>
  `,
  styles: `.volver { display: inline-block; padding: 14px 20px; color: #fff; font-weight: 600; text-decoration: none; }`,
})
export class AvisosChoferPage {}
