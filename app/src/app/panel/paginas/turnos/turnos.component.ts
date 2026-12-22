import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, mensajeError } from '../../core/api.service';
import { Chofer, HojaRuta, SaludBus, SemanaHojas } from '../../core/modelos';

/** Día calendario de Ecuador como AAAA-MM-DD. */
function hoyEc() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
}

function sumarDias(dia: string, n: number) {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lunes de la semana de ese día (las hojas de la cooperativa van de lunes a domingo). */
function lunesDe(dia: string) {
  const dow = new Date(`${dia}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(dia, -((dow + 6) % 7));
}

/** Reduce la foto para enviarla rápido sin perder legibilidad de las horas. */
async function reducirFoto(archivo: File, ladoMax = 2000): Promise<{ base64: string; tipo: string; url: string }> {
  const bitmap = await createImageBitmap(archivo);
  const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { base64: url.split(',')[1], tipo: 'image/jpeg', url };
}

interface Dia {
  fecha: string;
  hoja: HojaRuta | null;
}

@Component({
  selector: 'bm-turnos',
  imports: [FormsModule, DatePipe],
  templateUrl: './turnos.component.html',
  styleUrl: './turnos.component.css',
})
export class TurnosComponent implements OnInit {
  private api = inject(ApiService);

  buses = signal<SaludBus[]>([]);
  choferes = signal<Chofer[]>([]);
  busId = signal<number | null>(null);
  desde = signal(lunesDe(hoyEc()));
  semana = signal<SemanaHojas | null>(null);
  abierto = signal<string | null>(null);

  error = signal('');
  aviso = signal('');
  cargando = signal(false);
  leyendo = signal(false);
  guardando = signal(false);

  /** Hojas en revisión (de la foto o a mano). Mientras exista, se muestra el editor. */
  borrador = signal<HojaRuta[] | null>(null);
  foto = signal<string | null>(null);
  avisoFoto = signal('');

  hoy = hoyEc();
  choferesActivos = computed(() => this.choferes().filter((c) => c.activo));

  dias = computed<Dia[]>(() => {
    const s = this.semana();
    const hojas = new Map((s?.hojas ?? []).map((h) => [h.fecha, h]));
    return Array.from({ length: 7 }, (_, i) => {
      const fecha = sumarDias(this.desde(), i);
      return { fecha, hoja: hojas.get(fecha) ?? null };
    });
  });

  fin = computed(() => sumarDias(this.desde(), 6));

  plantaNombre = computed(() => {
    const id = this.semana()?.bus.choferPlantaId;
    return this.choferes().find((c) => c.id === id)?.nombre ?? null;
  });

  ngOnInit() {
    this.api.choferes().subscribe({ next: (c) => this.choferes.set(c), error: (e) => this.error.set(mensajeError(e)) });
    this.api.flota().subscribe({
      next: (f) => {
        this.buses.set(f.buses);
        if (f.buses.length) this.elegirBus(f.buses[0].id);
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  elegirBus(id: number) {
    this.busId.set(Number(id));
    this.cancelarBorrador();
    this.cargar();
  }

  moverSemana(n: number) {
    this.desde.set(sumarDias(this.desde(), 7 * n));
    this.cargar();
  }

  irAHoy() {
    this.desde.set(lunesDe(hoyEc()));
    this.cargar();
  }

  cargar() {
    const id = this.busId();
    if (!id) return;
    this.cargando.set(true);
    this.api.semanaHojas(id, this.desde()).subscribe({
      next: (s) => {
        this.semana.set(s);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }

  nombreChofer(h: HojaRuta) {
    if (h.choferId == null) return this.plantaNombre() ? `${this.plantaNombre()} (de planta)` : 'Sin chofer';
    return this.choferes().find((c) => c.id === h.choferId)?.nombre ?? 'Chofer';
  }

  resumenHoras(h: HojaRuta) {
    const primera = h.vueltas[0]?.find((x) => x);
    const ultima = [...(h.vueltas.at(-1) ?? [])].reverse().find((x) => x);
    return primera && ultima ? `${primera} a ${ultima}` : '';
  }

  // ---------- Chofer de planta y chofer por día ----------

  cambiarPlanta(choferId: number | null) {
    const s = this.semana();
    if (!s) return;
    this.api.choferPlanta(s.bus.id, choferId).subscribe({
      next: () => {
        this.semana.set({ ...s, bus: { ...s.bus, choferPlantaId: choferId } });
        this.mostrarAviso(choferId ? 'Chofer de planta actualizado.' : 'El bus quedó sin chofer de planta.');
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  cambiarChoferDia(h: HojaRuta, choferId: number | null) {
    if (!h.id) return;
    this.api.asignarChoferHoja(h.id, choferId).subscribe({
      next: () => {
        this.cargar();
        this.mostrarAviso('Chofer del día actualizado. Ya lo ve en su app.');
      },
      error: (e) => this.error.set(mensajeError(e)),
    });
  }

  borrar(h: HojaRuta) {
    if (!h.id || !confirm(`¿Borrar el turno del ${h.fecha}?`)) return;
    this.api.eliminarHoja(h.id).subscribe({ next: () => this.cargar(), error: (e) => this.error.set(mensajeError(e)) });
  }

  // ---------- Foto y editor ----------

  async subirFoto(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    this.error.set('');
    this.avisoFoto.set('');
    this.leyendo.set(true);
    try {
      const { base64, tipo, url } = await reducirFoto(archivo);
      this.foto.set(url);
      this.api.leerFotoHojas(base64, tipo).subscribe({
        next: (r) => {
          this.leyendo.set(false);
          if (!r.hojas.length) {
            this.error.set('No encontramos turnos en la foto. Pruebe con otra foto o llene la hoja a mano.');
            return;
          }
          const bus = this.semana()?.bus;
          if (r.codigoBus && bus && Number(r.codigoBus) !== Number(bus.codigo.replace(/\D/g, '')) ) {
            this.avisoFoto.set(`La hoja dice bus ${r.codigoBus} y usted tiene elegido el ${bus.codigo}. Revise antes de guardar.`);
          }
          this.borrador.set(r.hojas.map((h) => ({ ...h, vueltas: h.vueltas.map((v) => [...v]) })));
        },
        error: (e) => {
          this.leyendo.set(false);
          this.error.set(mensajeError(e));
        },
      });
    } catch {
      this.leyendo.set(false);
      this.error.set('No se pudo abrir esa imagen. Use una foto JPG o PNG.');
    }
  }

  /** Abre el editor con un día existente o uno nuevo, copiando las paradas del último turno cargado. */
  editar(d: Dia) {
    const base = d.hoja ?? [...(this.semana()?.hojas ?? [])].reverse().find((h) => !h.descansa) ?? null;
    const hoja: HojaRuta = d.hoja
      ? { ...d.hoja, paradas: [...d.hoja.paradas], vueltas: d.hoja.vueltas.map((v) => [...v]) }
      : {
          fecha: d.fecha,
          ruta: base?.ruta ?? this.semana()?.bus.linea ?? '',
          descansa: false,
          paradas: base ? [...base.paradas] : ['Salida', 'Llegada'],
          vueltas: [(base?.paradas ?? ['', '']).map(() => '')],
        };
    this.foto.set(null);
    this.avisoFoto.set('');
    this.borrador.set([hoja]);
  }

  cancelarBorrador() {
    this.borrador.set(null);
    this.foto.set(null);
    this.avisoFoto.set('');
  }

  agregarVuelta(h: HojaRuta) {
    h.vueltas.push(h.paradas.map(() => ''));
  }

  quitarVuelta(h: HojaRuta, i: number) {
    h.vueltas.splice(i, 1);
  }

  agregarParada(h: HojaRuta) {
    h.paradas.push('');
    h.vueltas.forEach((v) => v.push(''));
  }

  quitarParada(h: HojaRuta, j: number) {
    h.paradas.splice(j, 1);
    h.vueltas.forEach((v) => v.splice(j, 1));
  }

  quitarDia(i: number) {
    const b = [...(this.borrador() ?? [])];
    b.splice(i, 1);
    this.borrador.set(b.length ? b : null);
  }

  guardarBorrador() {
    const id = this.busId();
    const hojas = this.borrador();
    if (!id || !hojas) return;
    this.error.set('');
    this.guardando.set(true);
    // No se envía choferId: se mantiene el chofer que ya tenía cada día (o el de planta)
    const datos = hojas.map(({ fecha, ruta, descansa, paradas, vueltas, nota }) => ({
      fecha, ruta, descansa, paradas, vueltas, nota: nota || undefined,
    }));
    this.api.guardarHojas(id, datos).subscribe({
      next: (r) => {
        this.guardando.set(false);
        this.cancelarBorrador();
        // Se muestra la semana del primer día guardado
        this.desde.set(lunesDe(r[0]?.fecha ?? this.desde()));
        this.cargar();
        this.mostrarAviso(r.length === 1 ? 'Turno guardado.' : `${r.length} turnos guardados. Los choferes ya los ven en su app.`);
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(mensajeError(e));
      },
    });
  }

  private mostrarAviso(texto: string) {
    this.aviso.set(texto);
    setTimeout(() => this.aviso() === texto && this.aviso.set(''), 4000);
  }
}
