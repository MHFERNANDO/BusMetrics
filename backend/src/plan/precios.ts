/**
 * Precios de BusMetrics: la suscripción es por bus.
 * Este es el único lugar donde se cambian; la app los pide al servidor.
 */

/** Oferta de lanzamiento: USD por bus, solo el primer mes. */
export const PRECIO_PRIMER_MES = 15;

export interface TramoPrecio {
  /** Desde cuántos buses aplica este precio. */
  desde: number;
  /** USD al mes por cada bus del plan. */
  precio: number;
}

/** Precio mensual por bus según el tamaño del plan, de menor a mayor. Se aplica a todos los buses. */
export const TRAMOS: TramoPrecio[] = [
  { desde: 1, precio: 25 },
  { desde: 2, precio: 22 },
  { desde: 5, precio: 20 },
];

export const MAX_BUSES_PLAN = 100;

export function precioPorBus(buses: number): number {
  return TRAMOS.reduce((precio, t) => (buses >= t.desde ? t.precio : precio), TRAMOS[0].precio);
}

export function cotizar(buses: number) {
  const precioMensual = precioPorBus(buses);
  return {
    buses,
    precioPrimerMes: PRECIO_PRIMER_MES,
    precioMensual,
    totalPrimerMes: buses * PRECIO_PRIMER_MES,
    totalMensual: buses * precioMensual,
    tramos: TRAMOS,
  };
}
