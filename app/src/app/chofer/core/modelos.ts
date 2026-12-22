export type Sintoma = 'VIBRACION_FRENOS' | 'FUGA_AIRE' | 'FALLA_PUERTA' | 'TODO_NORMAL';

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: 'ADMIN' | 'CHOFER';
  empresa: string;
}

export interface BusResumen {
  id: number;
  codigo: string;
  linea: string | null;
  placa?: string | null;
}

export interface MarcaVuelta {
  id: number;
  vuelta: number; // 1 = primera
  salida: string;
  retrasoMin: number | null;
}

export interface Turno {
  id: number;
  inicio: string;
  kmRecorridos: number;
  odometroInicio?: number | null;
  bus: BusResumen & { kmTotal: number };
  hojaRuta: { id: number; fecha: string; ruta: string; paradas: string[]; vueltas: string[][]; nota: string | null } | null;
  marcas: MarcaVuelta[];
}

export const BOTONES_REPORTE: { sintoma: Sintoma; texto: string; tipo: 'malo' | 'bueno' }[] = [
  { sintoma: 'VIBRACION_FRENOS', texto: 'Vibra al frenar', tipo: 'malo' },
  { sintoma: 'FUGA_AIRE', texto: 'Fuga o ruido de aire', tipo: 'malo' },
  { sintoma: 'FALLA_PUERTA', texto: 'Falla la puerta', tipo: 'malo' },
  { sintoma: 'TODO_NORMAL', texto: 'Todo bien', tipo: 'bueno' },
];

/** Turno que la cooperativa le dio al bus para un día (hoja de ruta). */
export interface TurnoCooperativa {
  id: number;
  fecha: string; // AAAA-MM-DD
  ruta: string;
  descansa: boolean;
  paradas: string[];
  vueltas: string[][];
  nota: string | null;
  esPlanta: boolean;
  bus: { id: number; codigo: string; linea: string | null };
}

export interface MisTurnos {
  hoy: string;
  dias: number;
  turnos: TurnoCooperativa[];
}
