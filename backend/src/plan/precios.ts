/** Precios de BusMetrics: la suscripción es por bus. */
export const PRECIO_PRIMER_MES = 20; // USD por bus, primer mes
export const PRECIO_MENSUAL = 50; // USD por bus, desde el segundo mes
export const MAX_BUSES_PLAN = 100;

export function cotizar(buses: number) {
  return {
    buses,
    precioPrimerMes: PRECIO_PRIMER_MES,
    precioMensual: PRECIO_MENSUAL,
    totalPrimerMes: buses * PRECIO_PRIMER_MES,
    totalMensual: buses * PRECIO_MENSUAL,
  };
}
