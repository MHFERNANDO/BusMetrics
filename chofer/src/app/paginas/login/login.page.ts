import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonSpinner } from '@ionic/angular/standalone';
import { mensajeError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'bm-login',
  imports: [FormsModule, IonContent, IonButton, IonSpinner],
  template: `
    <ion-content>
      <form class="contenedor login" (ngSubmit)="entrar()">
        <img src="logo.svg" alt="BusMetrics" class="logo">
        <h1>Hola, chofer</h1>
        <p class="muted">Ingrese con el correo y la clave que le dio su cooperativa.</p>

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
      </form>
    </ion-content>
  `,
  styles: `
    .login { padding-top: 12vh; }
    .logo { height: 44px; margin-bottom: 20px; }
    h1 { font-size: 1.8rem; font-weight: 700; margin: 0 0 6px; color: var(--bm-navy); }
    p.muted { margin: 0 0 24px; }
    ion-button { margin-top: 12px; --border-radius: 16px; font-weight: 700; }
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
        this.router.navigate(['/bus'], { replaceUrl: true });
      },
      error: (e) => {
        this.error.set(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }
}
