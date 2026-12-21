// Tipos que devuelve la API (deben coincidir con el backend)

export type Rol = 'ADMIN' | 'CHOFER';
export type Estado = 'OPTIMO' | 'PREVENTIVO' | 'CRITICO';
export type Sintoma = 'VIBRACION_FRENOS' | 'FUGA_AIRE' | 'FALLA_PUERTA' | 'TODO_NORMAL';
export type TipoMantenimiento = 'PREVENTIVO' | 'CORRECTIVO';

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
  empresaId: number;
  empresa: string;
}

export interface SaludPieza {
  piezaId: number;
  clave: string;
  nombre: string;
  kmAlCambio: number;
  kmUso: number;
  riesgoBase: number;
  riesgo: number;
  conSintoma: boolean;
  kmRestantes: number;
  estado: Estado;
}

export interface SaludBus {
  id: number;
  codigo: string;
  placa: string | null;
  linea: string | null;
  kmTotal: number;
  estado: Estado;
  riesgoMax: number;
  reportesPendientes: number;
  piezas: SaludPieza[];
}

export interface ResumenFlota {
  totalBuses: number;
  criticos: number;
  preventivos: number;
  kmTotal: number;
  buses: SaludBus[];
}

export interface Reporte {
  id: number;
  busId: number;
  sintoma: Sintoma;
  kmBus: number;
  atendido: boolean;
  fecha: string;
  chofer: { nombre: string };
  bus?: { codigo: string };
}

export interface Mantenimiento {
  id: number;
  tipo: TipoMantenimiento;
  descripcion: string;
  repuesto: string | null;
  costo: string; // Decimal llega como texto
  kmBus: number;
  fecha: string;
  pieza: { nombre: string } | null;
  registradoPor: { nombre: string };
}

export interface Turno {
  id: number;
  inicio: string;
  fin: string | null;
  kmRecorridos: number;
  odometroInicio?: number | null;
  odometroFin?: number | null;
  kmDiferencia?: number | null;
  chofer: { nombre: string };
}


export interface DetalleBus extends SaludBus {
  activo: boolean;
  reportes: Reporte[];
  mantenimientos: Mantenimiento[];
  turnos: Turno[];
}

export interface Pieza {
  id: number;
  clave: string;
  nombre: string;
  beta: number;
  eta: number;
}

export interface Chofer {
  id: number;
  nombre: string;
  email: string;
  activo: boolean;
}
