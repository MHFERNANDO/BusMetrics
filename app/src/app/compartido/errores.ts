/** Saca el mensaje de error que manda NestJS. */
export function mensajeError(e: any): string {
  if (e?.status === 0) return 'Sin conexión con el servidor. Revise su internet.';
  const m = e?.error?.message;
  return Array.isArray(m) ? m.join('. ') : m || 'Algo salió mal. Intente de nuevo.';
}
