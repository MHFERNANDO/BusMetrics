/**
 * Motor de riesgo de BusMetrics (funciones puras, sin base de datos).
 *
 * Paso 1, Weibull:  F(t) = 1 - exp(-(t/η)^β)
 * Paso 2, Bayes:    P(F|S) = P(S|F)·P(F) / [P(S|F)·P(F) + P(S|¬F)·(1-P(F))]
 *
 * Caso del informe (frenos BUS-01): t=14500, β=2.4, η=16000 → 54.6 %;
 * con vibración reportada (0.85 / 0.29) → 77.9 %.
 */

export const UMBRAL_CRITICO = 0.7;
export const UMBRAL_PREVENTIVO = 0.4;

export type Estado = 'OPTIMO' | 'PREVENTIVO' | 'CRITICO';

export function weibullFalla(km: number, beta: number, eta: number): number {
  if (km <= 0) return 0;
  return 1 - Math.exp(-Math.pow(km / eta, beta));
}

export function bayesPosterior(prior: number, pSintomaFalla: number, pSintomaSinFalla: number): number {
  const num = pSintomaFalla * prior;
  const den = num + pSintomaSinFalla * (1 - prior);
  return den === 0 ? prior : num / den;
}

/** Kilómetros de uso en los que la pieza alcanza una probabilidad de falla dada. */
export function kmParaRiesgo(riesgo: number, beta: number, eta: number): number {
  return eta * Math.pow(-Math.log(1 - riesgo), 1 / beta);
}

export function estadoPorRiesgo(riesgo: number): Estado {
  if (riesgo >= UMBRAL_CRITICO) return 'CRITICO';
  if (riesgo >= UMBRAL_PREVENTIVO) return 'PREVENTIVO';
  return 'OPTIMO';
}

export interface ParametrosPieza {
  beta: number;
  eta: number;
  pSintomaFalla?: number | null;
  pSintomaSinFalla?: number | null;
}

export interface ResultadoPieza {
  kmUso: number;
  riesgoBase: number;      // Solo Weibull
  riesgo: number;          // Con Bayes si hay síntoma
  conSintoma: boolean;
  kmRestantes: number;     // Hasta llegar al umbral de inspección (70 %)
  estado: Estado;
}

export function evaluarPieza(kmUso: number, p: ParametrosPieza, sintomaReportado: boolean): ResultadoPieza {
  const uso = Math.max(0, kmUso);
  const base = weibullFalla(uso, p.beta, p.eta);
  const aplicaBayes = sintomaReportado && p.pSintomaFalla != null && p.pSintomaSinFalla != null;
  const riesgo = aplicaBayes ? bayesPosterior(base, p.pSintomaFalla!, p.pSintomaSinFalla!) : base;
  const kmRestantes = riesgo >= UMBRAL_CRITICO ? 0 : Math.max(0, kmParaRiesgo(UMBRAL_CRITICO, p.beta, p.eta) - uso);
  return { kmUso: uso, riesgoBase: base, riesgo, conSintoma: aplicaBayes, kmRestantes, estado: estadoPorRiesgo(riesgo) };
}

/** El estado del bus es el de su pieza más comprometida. */
export function estadoBus(riesgos: number[]): Estado {
  return estadoPorRiesgo(riesgos.length ? Math.max(...riesgos) : 0);
}
