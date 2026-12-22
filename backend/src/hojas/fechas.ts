/** Las hojas de ruta son por día calendario de Ecuador; se guardan como DATE (sin hora). */
const ZONA = 'America/Guayaquil';

/** Fecha de hoy en Ecuador, como YYYY-MM-DD. */
export function hoyEc(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());
}

export function aFecha(dia: string): Date {
  return new Date(`${dia}T00:00:00.000Z`);
}

export function aTexto(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

export function sumarDias(dia: string, n: number): string {
  const d = aFecha(dia);
  d.setUTCDate(d.getUTCDate() + n);
  return aTexto(d);
}

export const FORMATO_DIA = /^\d{4}-\d{2}-\d{2}$/;
