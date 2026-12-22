import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, mensajeError } from '../../core/api.service';
import { Chofer } from '../../core/modelos';

@Component({
  selector: 'bm-choferes',
  imports: [FormsModule],
  templateUrl: './choferes.component.html',
  styleUrl: './choferes.component.css',
})
export class ChoferesComponent implements OnInit {
  private api = inject(ApiService);

  choferes = signal<Chofer[]>([]);
  error = signal('');
  aviso = signal('');
  form = { nombre: '', email: '', password: '' };

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    this.api.choferes().subscribe({ next: (c) => this.choferes.set(c), error: (e) => this.error.set(mensajeError(e)) });
  }

  crear() {
    this.error.set('');
    this.aviso.set('');
    this.api.crearChofer(this.form).subscribe({
      next: (c) => {
        this.aviso.set(`Listo. ${c.nombre} ya puede entrar a la app con ${c.email} y la contraseña que puso.`);
        this.form = { nombre: '', email: '', password: '' };
        this.cargar();
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  cambiarActivo(c: Chofer) {
    this.api.editarChofer(c.id, { activo: !c.activo }).subscribe({
      next: () => this.cargar(),
      error: (e) => this.error.set(mensajeError(e)),
    });
  }
}
