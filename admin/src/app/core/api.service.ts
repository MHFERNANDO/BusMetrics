import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { Chofer, DetalleBus, Pieza, Reporte, ResumenFlota, TipoMantenimiento } from './modelos';

const API = environment.apiUrl + '/admin';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  flota() {
    return this.http.get<ResumenFlota>(`${API}/flota`);
  }

  piezas() {
    return this.http.get<Pieza[]>(`${API}/piezas`);
  }

  bus(id: number) {
    return this.http.get<DetalleBus>(`${API}/buses/${id}`);
  }

  crearBus(datos: {
    codigo: string; placa?: string; linea?: string; kmTotal?: number;
    piezas?: { piezaId: number; kmDesdeCambio: number }[];
  }) {
    return this.http.post<{ id: number }>(`${API}/buses`, datos);
  }

  editarBus(id: number, datos: { codigo?: string; placa?: string; linea?: string; activo?: boolean }) {
    return this.http.patch(`${API}/buses/${id}`, datos);
  }

  ajustarPieza(busId: number, piezaId: number, kmDesdeCambio: number) {
    return this.http.patch(`${API}/buses/${busId}/piezas/${piezaId}`, { kmDesdeCambio });
  }

  choferes() {
    return this.http.get<Chofer[]>(`${API}/choferes`);
  }

  crearChofer(datos: { nombre: string; email: string; password: string }) {
    return this.http.post<Chofer>(`${API}/choferes`, datos);
  }

  editarChofer(id: number, datos: { nombre?: string; activo?: boolean; password?: string }) {
    return this.http.patch<Chofer>(`${API}/choferes/${id}`, datos);
  }

  reportes(soloPendientes: boolean) {
    return this.http.get<Reporte[]>(`${API}/reportes`, {
      params: new HttpParams().set('pendientes', String(soloPendientes)),
    });
  }

  atenderReporte(id: number) {
    return this.http.patch(`${API}/reportes/${id}/atender`, {});
  }

  crearMantenimiento(datos: {
    busId: number; piezaId?: number; tipo: TipoMantenimiento; descripcion: string; repuesto?: string; costo: number;
  }) {
    return this.http.post(`${API}/mantenimientos`, datos);
  }
  
}

/** Saca el mensaje de error que manda NestJS. */
export function mensajeError(e: any): string {
  if (e?.status === 0) return 'No hay conexión con el servidor. ¿Está prendido el backend?';
  const m = e?.error?.message;
  return Array.isArray(m) ? m.join('. ') : m || 'Algo salió mal. Intente de nuevo.';
}
