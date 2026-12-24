import { Component, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { AvisosService } from '../../../compartido/avisos/avisos.service';
import { CampanaComponent } from '../../../compartido/avisos/campana.component';
import { AuthService } from '../../../compartido/auth.service';

@Component({
  selector: 'bm-layout',
  imports: [IonContent, RouterOutlet, RouterLink, RouterLinkActive, CampanaComponent],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.css',
})
export class LayoutComponent {
  auth = inject(AuthService);
  avisos = inject(AvisosService);
  /** Hoja "Más" del menú inferior (celular). */
  mas = signal(false);
  private contenido = viewChild(IonContent);
  private ruta = '';

  constructor() {
    // Al cambiar de pantalla se empieza arriba; al filtrar en la misma pantalla no se mueve
    inject(Router).events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      const ruta = e.urlAfterRedirects.split('?')[0];
      if (this.ruta && ruta !== this.ruta) this.contenido()?.scrollToTop(0);
      this.ruta = ruta;
    });
  }
}
