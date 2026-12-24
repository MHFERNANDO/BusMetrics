import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  Chofer, DetalleBus, DuracionPieza, FiltrosHistorial, HistorialTaller, HojaRuta, LecturaFoto, ModeloPieza, Pieza, PlanResumen, Reporte, ResumenFlota, SemanaHojas, Sugerencias, TipoMantenimiento,
} from './modelos';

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

  editarBus(id: number, datos: { codigo?: string; placa?: string; linea?: string; kmTotal?: number; activo?: boolean }) {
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
    busId: number; piezaId?: number; tipo: TipoMantenimiento; descripcion: string; repuesto?: string;
    taller?: string; proveedor?: string; costo: number;
  }) {
    return this.http.post(`${API}/mantenimientos`, datos);
  }

  // ---------- Historial de taller y duración de piezas ----------

  historial(f: FiltrosHistorial = {}) {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(f)) if (v != null && v !== '') params = params.set(k, String(v));
    return this.http.get<HistorialTaller>(`${API}/mantenimientos`, { params });
  }

  /** Repuestos, talleres y proveedores ya usados en la flota. */
  sugerencias() {
    return this.http.get<Sugerencias>(`${API}/mantenimientos/sugerencias`);
  }

  duracion() {
    return this.http.get<DuracionPieza[]>(`${API}/duracion`);
  }

  /** Vista técnica del equipo (apagada para clientes). */
  modelo() {
    return this.http.get<ModeloPieza[]>(`${API}/modelo`);
  }

  // ---------- Plan (la suscripción es por bus) ----------

  plan() {
    return this.http.get<PlanResumen>(`${API}/plan`);
  }

  cambiarPlan(buses: number) {
    return this.http.patch<PlanResumen>(`${API}/plan`, { buses });
  }

  // ---------- Turnos de la cooperativa ----------

  semanaHojas(busId: number, desde: string, dias = 7) {
    return this.http.get<SemanaHojas>(`${API}/hojas`, {
      params: new HttpParams().set('busId', busId).set('desde', desde).set('dias', dias),
    });
  }

  guardarHojas(busId: number, hojas: HojaRuta[]) {
    return this.http.put<HojaRuta[]>(`${API}/hojas`, { busId, hojas });
  }

  leerFotoHojas(imagen: string, tipo: string) {
    return this.http.post<LecturaFoto>(`${API}/hojas/leer-foto`, { imagen, tipo });
  }

  asignarChoferHoja(hojaId: number, choferId: number | null) {
    return this.http.patch<HojaRuta>(`${API}/hojas/${hojaId}/chofer`, { choferId });
  }

  eliminarHoja(hojaId: number) {
    return this.http.delete(`${API}/hojas/${hojaId}`);
  }

  choferPlanta(busId: number, choferId: number | null) {
    return this.http.patch(`${API}/buses/${busId}/chofer-planta`, { choferId });
  }
}

/** Saca el mensaje de error que manda NestJS. */
export function mensajeError(e: any): string {
  if (e?.status === 0) return 'No hay conexión con el servidor. ¿Está prendido el backend?';
  const m = e?.error?.message;
  return Array.isArray(m) ? m.join('. ') : m || 'Algo salió mal. Intente de nuevo.';
}
