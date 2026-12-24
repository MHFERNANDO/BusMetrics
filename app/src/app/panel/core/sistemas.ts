import { Pieza } from './modelos';

export interface Sistema {
  sistema: Pieza;
  partes: Pieza[];
}

/** Agrupa el catálogo plano en sistemas (frenos, embrague…) con sus partes. */
export function porSistema(piezas: Pieza[]): Sistema[] {
  return piezas
    .filter((p) => p.sistemaPadreId == null)
    .map((sistema) => ({ sistema, partes: piezas.filter((p) => p.sistemaPadreId === sistema.id) }));
}
