import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonSpinner } from '@ionic/angular/standalone';
import { environment } from '../../environments/environment';
import { AuthService } from '../compartido/auth.service';
import { mensajeError } from '../compartido/errores';
import { DatosRegistro } from '../compartido/modelos';
import { PRIMER_MES_RESPALDO, ResumenPlanComponent, TramoPrecio, TRAMOS_RESPALDO } from '../compartido/resumen-plan.component';

/** Alta de un propietario: sus datos, cuántos buses va a registrar y la vista de pago (sin cobro por ahora). */
@Component({
  selector: 'bm-registro',
  imports: [FormsModule, RouterLink, IonContent, IonButton, IonSpinner, ResumenPlanComponent],
  template: `
    <ion-content>
      <div class="contenedor registro">
        <img src="logo.svg" alt="BusMetrics" class="logo">
        <ol class="pasos" aria-label="Pasos">
          <li [class.activo]="paso() === 1">1. Sus datos</li>
          <li [class.activo]="paso() === 2">2. Pago</li>
        </ol>

        @if (paso() === 1) {
          <form #f="ngForm" (ngSubmit)="continuar()">
            <h1>Cree su cuenta de propietario</h1>
            <p class="muted">Con esta cuenta maneja sus buses, sus choferes y los turnos de la cooperativa.</p>

            <label class="campo"><span>Su nombre</span>
              <input name="nombre" autocomplete="name" [(ngModel)]="datos.nombre" required minlength="2">
            </label>
            <label class="campo"><span>Nombre de su flota</span>
              <input name="empresa" autocomplete="organization" placeholder="Ej: Transportes Martínez" [(ngModel)]="datos.empresa" required minlength="2">
            </label>
            <label class="campo"><span>Correo</span>
              <input name="email" type="email" inputmode="email" autocomplete="email" [(ngModel)]="datos.email" required email>
            </label>
            <label class="campo"><span>Clave (mínimo 8 caracteres)</span>
              <input name="password" type="password" autocomplete="new-password" [(ngModel)]="datos.password" required minlength="8">
            </label>

            <div class="campo">
              <span id="buses-label">¿Cuántos buses va a registrar?</span>
              <div class="contador" role="group" aria-labelledby="buses-label">
                <button type="button" (click)="cambiarBuses(-1)" [disabled]="datos.buses <= 1" aria-label="Un bus menos">−</button>
                <input name="buses" type="number" inputmode="numeric" min="1" max="100" [(ngModel)]="datos.buses" aria-labelledby="buses-label">
                <button type="button" (click)="cambiarBuses(1)" [disabled]="datos.buses >= 100" aria-label="Un bus más">+</button>
              </div>
              <small class="muted">La suscripción es por bus. Si luego tiene más buses, amplía su plan desde el panel.</small>
            </div>

            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

            <ion-button type="submit" expand="block" size="large">Continuar al pago</ion-button>
          </form>
        } @else {
          <h1>Pago de su plan</h1>
          <p class="muted">{{ datos.empresa }} · {{ datos.email }}</p>

          <bm-resumen-plan [buses]="datos.buses" [precioPrimerMes]="precioPrimerMes()" [tramos]="tramos()" />

          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

          <ion-button expand="block" size="large" (click)="crear()" [disabled]="creando()">
            @if (creando()) { <ion-spinner name="dots" /> } @else { Crear mi cuenta }
          </ion-button>
          <button type="button" class="volver" (click)="paso.set(1)" [disabled]="creando()">Volver a mis datos</button>
        }

        <p class="ya">¿Ya tiene cuenta? <a routerLink="/login">Ingrese aquí</a></p>
      </div>
    </ion-content>
  `,
  styles: `
    .registro { padding-top: 6vh; padding-bottom: 40px; }
    .logo { height: 40px; margin-bottom: 18px; }
    h1 { font-size: 1.6rem; font-weight: 700; margin: 0 0 6px; color: var(--bm-navy); }
    p.muted { margin: 0 0 22px; }
    .pasos { list-style: none; padding: 0; margin: 0 0 22px; display: flex; gap: 8px; }
    .pasos li { flex: 1; text-align: center; font-size: .85rem; font-weight: 700; color: var(--bm-muted); padding: 8px; border-bottom: 3px solid var(--bm-line); }
    .pasos li.activo { color: var(--bm-navy); border-color: #C8102E; }
    .contador { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
    .contador input { width: 90px; text-align: center; font-size: 1.2rem; padding: 12px; border: 2px solid var(--bm-line); border-radius: 14px; background: #fff; color: inherit; }
    .contador button { width: 48px; height: 48px; border-radius: 14px; border: 0; background: #EAF1FA; color: var(--bm-navy); font-size: 1.4rem; font-weight: 700; cursor: pointer; }
    .contador button:disabled { opacity: .4; }
    small { display: block; font-size: .85rem; }
    bm-resumen-plan { margin-bottom: 18px; }
    ion-button { margin-top: 12px; --border-radius: 16px; font-weight: 700; }
    .volver { display: block; margin: 14px auto 0; background: none; border: 0; color: var(--bm-muted); font: inherit; text-decoration: underline; cursor: pointer; }
    .ya { margin-top: 28px; text-align: center; }
    .ya a { color: #C8102E; font-weight: 700; }
  `,
})
export class RegistroPage implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private http = inject(HttpClient);

  paso = signal<1 | 2>(1);
  creando = signal(false);
  error = signal('');
  precioPrimerMes = signal(PRIMER_MES_RESPALDO);
  tramos = signal<TramoPrecio[]>(TRAMOS_RESPALDO);

  datos: DatosRegistro = { nombre: '', email: '', password: '', empresa: '', buses: 1 };

  ngOnInit() {
    // Los precios salen del servidor; si no responde se quedan los de lanzamiento
    this.http
      .get<{ precioPrimerMes: number; tramos: TramoPrecio[] }>(`${environment.apiUrl}/plan/precios`)
      .subscribe({
        next: (p) => {
          this.precioPrimerMes.set(p.precioPrimerMes);
          this.tramos.set(p.tramos);
        },
        error: () => undefined,
      });
  }

  cambiarBuses(n: number) {
    this.datos.buses = Math.min(100, Math.max(1, Math.round(Number(this.datos.buses) || 1) + n));
  }

  continuar() {
    const d = this.datos;
    d.buses = Math.min(100, Math.max(1, Math.round(Number(d.buses) || 1)));
    if (d.nombre.trim().length < 2 || d.empresa.trim().length < 2) return this.error.set('Escriba su nombre y el de su flota.');
    if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) return this.error.set('Escriba un correo válido.');
    if (d.password.length < 8) return this.error.set('La clave debe tener al menos 8 caracteres.');
    this.error.set('');
    this.paso.set(2);
  }

  crear() {
    this.error.set('');
    this.creando.set(true);
    this.auth.registro({ ...this.datos, email: this.datos.email.trim() }).subscribe({
      next: () => {
        this.creando.set(false);
        // Lo primero que hace un propietario nuevo es registrar su bus
        this.router.navigateByUrl('/panel/buses/nuevo', { replaceUrl: true });
      },
      error: (e) => {
        this.creando.set(false);
        this.error.set(mensajeError(e));
      },
    });
  }
}
