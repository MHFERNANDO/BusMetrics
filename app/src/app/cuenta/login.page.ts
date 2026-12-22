import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonSpinner } from '@ionic/angular/standalone';
import { AuthService } from '../compartido/auth.service';
import { mensajeError } from '../compartido/errores';

/** Login único: según el rol de la cuenta abre el panel del propietario o la app del chofer. */
@Component({
  selector: 'bm-login',
  imports: [FormsModule, RouterLink, IonContent, IonButton, IonSpinner],
  template: `
    <ion-content>
      <form class="contenedor login" (ngSubmit)="entrar()">
        <img src="logo.svg" alt="BusMetrics" class="logo">
        <h1>Ingrese a BusMetrics</h1>
        <p class="muted">Propietarios y choferes entran aquí con su correo y su clave.</p>

        <label class="campo"><span>Correo</span>
          <input name="email" type="email" inputmode="email" autocomplete="username" [(ngModel)]="email" required>
        </label>
        <label class="campo"><span>Clave</span>
          <input name="password" type="password" autocomplete="current-password" [(ngModel)]="password" required>
        </label>

        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

        <ion-button type="submit" expand="block" size="large" [disabled]="cargando()">
          @if (cargando()) { <ion-spinner name="dots" /> } @else { Entrar }
        </ion-button>

        <div class="nuevo">
          <p><b>¿Es propietario de buses y aún no tiene cuenta?</b></p>
          <a routerLink="/registro">Crear cuenta de propietario</a>
          <p class="muted chico">Si es chofer, pida su acceso al propietario del bus.</p>
        </div>
      </form>
    </ion-content>
  `,
  styles: `
    .login { padding-top: 10vh; }
    .logo { height: 44px; margin-bottom: 20px; }
    h1 { font-size: 1.8rem; font-weight: 700; margin: 0 0 6px; color: var(--bm-navy); }
    p.muted { margin: 0 0 24px; }
    ion-button { margin-top: 12px; --border-radius: 16px; font-weight: 700; }
    .nuevo { margin-top: 32px; padding-top: 20px; border-top: 1px solid var(--bm-line); }
    .nuevo p { margin: 0 0 6px; }
    .nuevo a { display: inline-block; font-weight: 700; color: #C8102E; font-size: 1.05rem; margin-bottom: 10px; }
    .chico { font-size: .88rem; margin: 0 !important; }
  `,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);

  email = '';
  password = '';
  cargando = signal(false);
  error = signal('');

  entrar() {
    this.error.set('');
    this.cargando.set(true);
    this.auth.login(this.email, this.password).subscribe({
      next: () => {
        this.cargando.set(false);
        this.router.navigateByUrl(this.auth.inicio(), { replaceUrl: true });
      },
      error: (e) => {
        this.error.set(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }
}
