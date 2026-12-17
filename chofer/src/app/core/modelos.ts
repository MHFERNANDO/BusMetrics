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

export interface Turno {
  id: number;
  inicio: string;
  kmRecorridos: number;
  bus: BusResumen & { kmTotal: number };
}

export const BOTONES_REPORTE: { sintoma: Sintoma; texto: string; tipo: 'malo' | 'bueno' }[] = [
  { sintoma: 'VIBRACION_FRENOS', texto: 'Vibra al frenar', tipo: 'malo' },
  { sintoma: 'FUGA_AIRE', texto: 'Fuga o ruido de aire', tipo: 'malo' },
  { sintoma: 'FALLA_PUERTA', texto: 'Falla la puerta', tipo: 'malo' },
  { sintoma: 'TODO_NORMAL', texto: 'Todo bien', tipo: 'bueno' },
];
