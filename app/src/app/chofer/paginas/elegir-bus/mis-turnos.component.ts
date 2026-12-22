import { Component, computed, input, output, signal } from '@angular/core';
import { MisTurnos, TurnoCooperativa } from '../../core/modelos';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function etiquetaDia(fecha: string) {
  const d = new Date(`${fecha}T00:00:00Z`);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
}

/** Minutos desde la medianoche de una hora H:MM (o null si está vacía). */
function minutos(hora: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hora);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function primeraHora(v: string[]) {
  return v.find((h) => h) ?? '';
}

function ultimaHora(v: string[]) {
  return [...v].reverse().find((h) => h) ?? '';
}

/** Turnos que la cooperativa asignó al chofer: el de hoy en detalle y el resto de la semana. */
@Component({
  selector: 'bm-mis-turnos',
  template: `
    @if (datos(); as d) {
      <section class="mt">
        <div class="section-head"><h2>Tu turno de hoy</h2><span>{{ etiqueta(d.hoy) }}</span></div>

        @for (t of hoy(); track t.id) {
          <article class="hoy-card" [class.descanso]="t.descansa">
            @if (t.descansa) {
              <p class="titulo-descanso">Hoy descansas</p>
              <p class="sub">{{ nombreBus(t.bus.codigo) }} no tiene salidas para ti hoy.</p>
            } @else {
              <div class="hoy-top">
                <span class="bus">{{ nombreBus(t.bus.codigo) }}</span>
                @if (!t.esPlanta) { <span class="pill">Asignado solo hoy</span> }
              </div>
              <p class="ruta">{{ t.ruta }}</p>

              <div class="cifras">
                <div><b>{{ primera(t) || '—' }}</b><span>primera salida</span></div>
                <div><b>{{ t.vueltas.length }}</b><span>{{ t.vueltas.length === 1 ? 'vuelta' : 'vueltas' }}</span></div>
                <div><b>{{ ultima(t) || '—' }}</b><span>última llegada</span></div>
              </div>

              @if (siguiente(t); as s) {
                <p class="proxima">Próxima salida: <b>{{ s.hora }}</b> (vuelta {{ s.n }})</p>
              }
              @if (t.nota) { <p class="nota">{{ t.nota }}</p> }

              <button type="button" class="btn-empezar" [disabled]="ocupado()" (click)="empezar.emit(t.bus.id)">
                {{ ocupado() ? 'Empezando…' : 'Empezar turno en ' + nombreBus(t.bus.codigo) }}
              </button>

              <button type="button" class="ver-horario" (click)="abierto.set(abierto() === t.id ? null : t.id)" [attr.aria-expanded]="abierto() === t.id">
                {{ abierto() === t.id ? 'Ocultar horario' : 'Ver horario completo' }}
              </button>
              @if (abierto() === t.id) {
                <div class="tabla">
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        @for (p of t.paradas; track $index) { <th>{{ p }}</th> }
                      </tr>
                    </thead>
                    <tbody>
                      @for (v of t.vueltas; track $index; let k = $index) {
                        <tr [class.pasada]="yaPaso(v)" [class.proxima]="siguiente(t)?.n === k + 1">
                          <td class="n">{{ k + 1 }}</td>
                          @for (h of v; track $index) { <td>{{ h || '—' }}</td> }
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            }
          </article>
        } @empty {
          <div class="vacio">
            <b>Hoy no tienes turno asignado</b>
            <p>Para empezar a manejar, el propietario debe cargar la hoja de turnos de hoy en BusMetrics. Cuando lo haga, aparecerá aquí.</p>
            <button type="button" class="btn-sec" (click)="actualizar.emit()">Volver a revisar</button>
          </div>
        }

        @if (proximos().length) {
          <div class="section-head"><h2>Próximos días</h2></div>
          <ul class="semana">
            @for (t of proximos(); track t.id) {
              <li [class.descanso]="t.descansa">
                <span class="dia">{{ etiqueta(t.fecha) }}</span>
                @if (t.descansa) {
                  <span class="det">Descansas</span>
                } @else {
                  <span class="det">
                    <b>{{ nombreBus(t.bus.codigo) }}</b> · {{ t.ruta }}
                    <small>{{ t.vueltas.length }} vueltas · {{ rango(t) }}</small>
                  </span>
                }
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
  styles: `
    .mt { margin-bottom: 8px; }
    .section-head { display: flex; justify-content: space-between; align-items: baseline; margin: 18px 2px 10px; }
    .section-head h2 { font-size: 1.05rem; font-weight: 800; color: var(--bm-ink, #0f172a); margin: 0; }
    .section-head span { font-size: .82rem; color: var(--bm-muted, #64748b); }

    .hoy-card { background: #fff; border: 1px solid var(--bm-border, #e2e8f0); border-left: 5px solid #C8102E; border-radius: 18px; padding: 16px; }
    .hoy-card.descanso { border-left-color: var(--bm-green, #16a34a); }
    .titulo-descanso { font-size: 1.3rem; font-weight: 800; color: var(--bm-green, #16a34a); margin: 0; }
    .cifras { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0 4px; }
    .cifras div { background: #f8fafc; border-radius: 12px; padding: 10px 8px; text-align: center; }
    .cifras b { display: block; font-size: 1.25rem; color: var(--bm-ink, #0f172a); font-variant-numeric: tabular-nums; }
    .cifras span { font-size: .72rem; color: var(--bm-muted, #64748b); }
    .proxima { margin: 10px 0 0; font-size: .95rem; color: var(--bm-ink, #0f172a); }
    .proxima b { color: #C8102E; font-size: 1.1rem; }
    .ver-horario { display: block; width: 100%; margin-top: 10px; background: none; border: 0; color: var(--bm-muted, #64748b); font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; padding: 6px; }
    .vacio b { display: block; color: var(--bm-ink, #0f172a); font-size: 1rem; margin-bottom: 4px; }
    .vacio p { margin: 0 0 12px; }
    .btn-sec { border: 0; border-radius: 12px; background: #EAF1FA; color: #0B172D; font: inherit; font-weight: 700; padding: 10px 14px; cursor: pointer; }
    .hoy-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .bus { font-weight: 800; font-size: 1.15rem; color: var(--bm-ink, #0f172a); }
    .pill { font-size: .72rem; font-weight: 700; background: #FFE7A8; color: #7a5300; padding: 3px 9px; border-radius: 999px; }
    .ruta { font-weight: 700; margin: 6px 0 2px; color: var(--bm-ink, #0f172a); }
    .sub { margin: 0; color: var(--bm-muted, #64748b); font-size: .9rem; }
    .sub b { color: #C8102E; }
    .nota { margin: 6px 0 0; font-size: .85rem; color: var(--bm-muted, #64748b); }

    .tabla { overflow-x: auto; margin: 12px -4px 0; -webkit-overflow-scrolling: touch; }
    table { border-collapse: collapse; font-size: .85rem; min-width: 100%; }
    th { text-align: left; font-size: .72rem; font-weight: 700; color: var(--bm-muted, #64748b); padding: 6px; white-space: nowrap; border-bottom: 1px solid var(--bm-border, #e2e8f0); }
    td { padding: 7px 6px; white-space: nowrap; font-variant-numeric: tabular-nums; border-bottom: 1px solid #f1f5f9; }
    td.n { color: var(--bm-muted, #64748b); font-weight: 700; }
    tr.pasada td { color: #94a3b8; }
    tr.proxima td { background: #fdeaed; font-weight: 700; color: #9d0c24; }

    .btn-empezar { margin-top: 14px; width: 100%; border: 0; border-radius: 14px; background: #C8102E; color: #fff; font: inherit; font-weight: 700; padding: 13px; cursor: pointer; }
    .btn-empezar:disabled { opacity: .6; }

    .vacio { background: #fff; border: 1px dashed var(--bm-border, #e2e8f0); border-radius: 16px; padding: 14px 16px; color: var(--bm-muted, #64748b); font-size: .9rem; }

    .semana { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .semana li { display: flex; gap: 12px; background: #fff; border: 1px solid var(--bm-border, #e2e8f0); border-radius: 14px; padding: 10px 14px; font-size: .9rem; }
    .semana li.descanso { background: #f8fafc; }
    .dia { min-width: 104px; font-weight: 700; color: var(--bm-ink, #0f172a); }
    .det { color: var(--bm-ink, #0f172a); }
    .det small { display: block; color: var(--bm-muted, #64748b); }
    .descanso .det { color: var(--bm-green, #16a34a); font-weight: 700; }
  `,
})
export class MisTurnosComponent {
  datos = input<MisTurnos | null>(null);
  ocupado = input(false);
  empezar = output<number>();
  actualizar = output<void>();
  abierto = signal<number | null>(null);

  hoy = computed(() => {
    const d = this.datos();
    return d ? d.turnos.filter((t) => t.fecha === d.hoy) : [];
  });

  proximos = computed(() => {
    const d = this.datos();
    return d ? d.turnos.filter((t) => t.fecha !== d.hoy) : [];
  });

  etiqueta = etiquetaDia;

  /** "088" → "Bus 088"; "BUS-01" se deja igual. */
  nombreBus(codigo: string) {
    return /^\d/.test(codigo) ? `Bus ${codigo}` : codigo;
  }

  primera(t: TurnoCooperativa) {
    return primeraHora(t.vueltas[0] ?? []);
  }

  ultima(t: TurnoCooperativa) {
    return ultimaHora(t.vueltas.at(-1) ?? []);
  }

  rango(t: TurnoCooperativa) {
    const a = primeraHora(t.vueltas[0] ?? []);
    const b = ultimaHora(t.vueltas.at(-1) ?? []);
    return a && b ? `${a} a ${b}` : '';
  }

  private ahora() {
    const ec = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Guayaquil' }));
    return ec.getHours() * 60 + ec.getMinutes();
  }

  yaPaso(v: string[]) {
    const fin = minutos(ultimaHora(v));
    return fin != null && fin < this.ahora();
  }

  /** Primera vuelta cuya salida todavía no pasa. */
  siguiente(t: TurnoCooperativa) {
    const ahora = this.ahora();
    const i = t.vueltas.findIndex((v) => (minutos(primeraHora(v)) ?? -1) >= ahora);
    return i >= 0 ? { n: i + 1, hora: primeraHora(t.vueltas[i]) } : null;
  }
}
