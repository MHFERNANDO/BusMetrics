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
  nombre: string;
  kmUso: number;
  riesgo: number;
  riesgoProximo: number;
  conSintoma: boolean;
  estado: Estado;
  kmRestantes: number;
  diasRestantes: number | null;
  horizonteDias: number | null;
  horizonteKm: number;
  /** Ajuste periódico: no suma al riesgo del sistema. */
  esAjuste: boolean;
  subPiezas?: SaludPieza[];
  subPiezaCritica?: { nombre: string; riesgo: number } | null;
}

/** Cuánto dura una pieza en esta flota frente a lo normal. */
export interface DuracionPieza {
  piezaId: number;
  nombre: string;
  sistema: string | null;
  revisarKm: number;
  normalKm: number;
  cambios: number;
  fallas: number;
}

export type Confianza = 'CATALOGO' | 'BAJA' | 'MEDIA' | 'ALTA';

/** Lo que el modelo aprendió de los mantenimientos de la flota. */
export interface AjusteEta {
  etaBase: number;
  eta: number;
  observaciones: number;
  fallas: number;
  confianza: Confianza;
}

export interface SaludBus {
  id: number;
  codigo: string;
  placa: string | null;
  linea: string | null;
  kmTotal: number;
  kmDia: number | null;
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
  taller: string | null;
  proveedor: string | null;
  costo: string; // Decimal llega como texto
  kmBus: number;
  kmPieza: number | null;
  fecha: string;
  pieza: { nombre: string } | null;
  registradoPor: { nombre: string };
}

export interface MantenimientoFlota extends Omit<Mantenimiento, 'costo' | 'pieza'> {
  costo: number;
  bus: { id: number; codigo: string; activo: boolean };
  pieza: { id: number; nombre: string } | null;
}

/** Gasto agrupado por repuesto, taller o proveedor. */
export interface GrupoGasto {
  nombre: string;
  cantidad: number;
  correctivos: number;
  gasto: number;
  costoPromedio: number;
  vidaPromedio: number | null;
}

/** Nombres ya usados en la flota, para sugerirlos al escribir. */
export interface Sugerencias {
  repuestos: string[];
  talleres: string[];
  proveedores: string[];
}

export interface HistorialTaller {
  items: MantenimientoFlota[];
  resumen: {
    cantidad: number;
    gastoTotal: number;
    costoPromedio: number;
    preventivos: { cantidad: number; gasto: number };
    correctivos: { cantidad: number; gasto: number };
    porMes: { mes: string; preventivo: number; correctivo: number }[];
    porPieza: { piezaId: number; nombre: string; cambios: number; fallas: number; gasto: number; vidaPromedio: number | null }[];
    porRepuesto: GrupoGasto[];
    porTaller: GrupoGasto[];
    porProveedor: GrupoGasto[];
    porBus: { busId: number; codigo: string; activo: boolean; cantidad: number; gasto: number }[];
  };
}

export interface FiltrosHistorial {
  busId?: number | null;
  piezaId?: number | null;
  tipo?: TipoMantenimiento | null;
  desde?: string | null;
  hasta?: string | null;
}

/** Solo para la vista técnica del equipo. */
export interface ModeloPieza extends AjusteEta {
  piezaId: number;
  clave: string;
  nombre: string;
  sistema: string | null;
  beta: number;
  km70Base: number;
  km70: number;
  vidaPromedio: number | null;
  vidas: { km: number; falla: boolean }[];
  sintoma: Sintoma | null;
  pSintomaFalla: number | null;
  pSintomaSinFalla: number | null;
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
  hojaRuta?: { ruta: string; vueltas: string[][] } | null;
  marcas?: { vuelta: number; salida: string; retrasoMin: number | null }[];
}


export interface DetalleBus extends SaludBus {
  activo: boolean;
  reportes: Reporte[];
  mantenimientos: Mantenimiento[];
  turnos: Turno[];
}

export interface Pieza {
  id: number;
  sistemaPadreId: number | null;
  nombre: string;
}

export interface Chofer {
  id: number;
  nombre: string;
  email: string;
  activo: boolean;
}

/** Turno de la cooperativa para un bus en un día (hoja de ruta impresa). */
export interface HojaRuta {
  id?: number;
  busId?: number;
  fecha: string; // AAAA-MM-DD
  ruta: string;
  descansa: boolean;
  paradas: string[];
  vueltas: string[][];
  choferId?: number | null;
  nota?: string | null;
}

export interface SemanaHojas {
  bus: { id: number; codigo: string; linea: string | null; choferPlantaId: number | null };
  desde: string;
  dias: number;
  hojas: HojaRuta[];
}

export interface LecturaFoto {
  codigoBus: string | null;
  hojas: HojaRuta[];
}

export interface PlanResumen {
  estado: 'PENDIENTE_PAGO' | 'ACTIVO';
  buses: number;
  busesActivos: number;
  precioPrimerMes: number;
  precioMensual: number;
  totalPrimerMes: number;
  totalMensual: number;
  tramos: { desde: number; precio: number }[];
}
