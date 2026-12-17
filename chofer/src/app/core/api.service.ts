import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { BusResumen, Sintoma, Turno } from './modelos';

const API = environment.apiUrl + '/chofer';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  buses() {
    return this.http.get<BusResumen[]>(`${API}/buses`);
  }

  turnoActivo() {
    return this.http.get<{ turno: Turno | null }>(`${API}/turno`);
  }

  iniciarTurno(busId: number) {
    return this.http.post<Turno>(`${API}/turnos`, { busId });
  }

  sumarKm(turnoId: number, km: number, lat?: number, lng?: number) {
    return this.http.post<{ kmTurno: number }>(`${API}/turnos/${turnoId}/km`, { km, lat, lng });
  }

  finalizarTurno(turnoId: number, odometroFin?: number) {
  return this.http.post(`${API}/turnos/${turnoId}/fin`, { odometroFin });
}

  reportar(sintoma: Sintoma) {
    return this.http.post(`${API}/reportes`, { sintoma });
  }
}

export function mensajeError(e: any): string {
  if (e?.status === 0) return 'Sin conexión. Revise el internet del celular.';
  const m = e?.error?.message;
  return Array.isArray(m) ? m.join('. ') : m || 'Algo salió mal. Intente de nuevo.';
}
