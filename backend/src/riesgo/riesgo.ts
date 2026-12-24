/**
 * Motor de riesgo de BusMetrics (funciones puras, sin base de datos).
 *
 * Paso 1, Weibull:  F(t) = 1 - exp(-(t/η)^β)
 * Paso 2, Bayes:    P(F|S) = P(S|F)·P(F) / [P(S|F)·P(F) + P(S|¬F)·(1-P(F))]
 *
 * Paso 3, aprendizaje: η se ajusta con las vidas reales de las piezas que registra el taller
 *         (Bayes conjugado de Weibull con β conocido, ver ajustarEta).
 * Paso 4, horizonte: probabilidad de que la pieza falle en los próximos 30 días,
 *         dado que hoy sigue funcionando (probabilidad condicional).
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

// ---------------------------------------------------------------------------
// Aprendizaje de η con el historial del taller
// ---------------------------------------------------------------------------

/** Vida observada de una pieza: los km que duró hasta que se cambió. */
export interface Observacion {
  km: number;
  /** true = se cambió porque falló (correctivo). false = se cambió antes de fallar (preventivo, dato censurado). */
  falla: boolean;
}

/** Peso del valor de catálogo: equivale a haber visto 3 fallas alrededor de η del catálogo. */
export const PESO_CATALOGO = 3;

export type Confianza = 'CATALOGO' | 'BAJA' | 'MEDIA' | 'ALTA';

export interface AjusteEta {
  etaBase: number;      // η del catálogo (informe)
  eta: number;          // η ajustado con el historial
  observaciones: number;
  fallas: number;
  confianza: Confianza;
}

/**
 * Ajusta la vida característica η con las vidas observadas, manteniendo β del catálogo.
 *
 * Con β conocido, θ = η^β tiene un prior conjugado Gamma inversa(a, b):
 *   prior:     a₀ = n₀ + 1,  b₀ = n₀ · η₀^β       (media = η₀^β)
 *   posterior: a = a₀ + r,   b = b₀ + Σ tᵢ^β
 * donde r es el número de fallas y la suma incluye también las piezas cambiadas
 * antes de fallar (preventivos), que solo aportan los km que aguantaron.
 * Se usa la media posterior de θ:  η = (b / (a − 1))^(1/β).
 * Sin historial devuelve exactamente η₀, así que el caso del informe no cambia.
 */
export function ajustarEta(beta: number, etaBase: number, obs: Observacion[], peso = PESO_CATALOGO): AjusteEta {
  const validas = obs.filter((o) => Number.isFinite(o.km) && o.km > 0);
  const fallas = validas.filter((o) => o.falla).length;
  const a = peso + 1 + fallas;
  const b = peso * Math.pow(etaBase, beta) + validas.reduce((s, o) => s + Math.pow(o.km, beta), 0);
  const eta = Math.pow(b / (a - 1), 1 / beta);
  const confianza: Confianza = validas.length === 0 ? 'CATALOGO' : fallas >= 8 ? 'ALTA' : fallas >= 3 ? 'MEDIA' : 'BAJA';
  return { etaBase, eta, observaciones: validas.length, fallas, confianza };
}

/**
 * Probabilidad de que la pieza falle en los próximos Δ km, sabiendo que lleva t km sin fallar:
 *   P(T ≤ t+Δ | T > t) = 1 − exp((t/η)^β − ((t+Δ)/η)^β)
 */
export function probFallaProximos(kmUso: number, deltaKm: number, beta: number, eta: number): number {
  if (deltaKm <= 0) return 0;
  const t = Math.max(0, kmUso);
  return 1 - Math.exp(Math.pow(t / eta, beta) - Math.pow((t + deltaKm) / eta, beta));
}

// ---------------------------------------------------------------------------
// Evaluación de una pieza
// ---------------------------------------------------------------------------

export interface ParametrosPieza {
  beta: number;
  eta: number;
  pSintomaFalla?: number | null;
  pSintomaSinFalla?: number | null;
}

/** Días hacia adelante para la probabilidad de falla próxima. */
export const HORIZONTE_DIAS = 30;
/** Si el bus todavía no tiene turnos, se usa este horizonte en km. */
export const HORIZONTE_KM_SIN_RITMO = 3000;

export interface OpcionesEvaluacion {
  /** Promedio de km por día del bus (últimos 30 días). null si no hay datos. */
  kmDia?: number | null;
}

export interface ResultadoPieza {
  kmUso: number;
  riesgoBase: number;      // Solo Weibull
  riesgo: number;          // Con Bayes si hay síntoma
  conSintoma: boolean;
  kmRestantes: number;     // Hasta llegar al umbral de inspección (70 %)
  estado: Estado;
  beta: number;
  eta: number;             // η usado (ya ajustado con el historial, si lo hay)
  horizonteKm: number;     // Km que cubre "próximos 30 días" (o 3.000 km sin ritmo)
  horizonteDias: number | null;
  riesgoProximo: number;   // Probabilidad de fallar en ese horizonte, dado que hoy funciona
  diasRestantes: number | null; // Días hasta el 70 % al ritmo actual del bus
}

export function evaluarPieza(
  kmUso: number,
  p: ParametrosPieza,
  sintomaReportado: boolean,
  opciones: OpcionesEvaluacion = {},
): ResultadoPieza {
  const uso = Math.max(0, kmUso);
  const base = weibullFalla(uso, p.beta, p.eta);
  const aplicaBayes = sintomaReportado && p.pSintomaFalla != null && p.pSintomaSinFalla != null;
  const conSintoma = (x: number) => (aplicaBayes ? bayesPosterior(x, p.pSintomaFalla!, p.pSintomaSinFalla!) : x);
  const riesgo = conSintoma(base);
  const kmRestantes = riesgo >= UMBRAL_CRITICO ? 0 : Math.max(0, kmParaRiesgo(UMBRAL_CRITICO, p.beta, p.eta) - uso);

  const kmDia = opciones.kmDia && opciones.kmDia > 0 ? opciones.kmDia : null;
  const horizonteKm = kmDia ? kmDia * HORIZONTE_DIAS : HORIZONTE_KM_SIN_RITMO;
  return {
    kmUso: uso,
    riesgoBase: base,
    riesgo,
    conSintoma: aplicaBayes,
    kmRestantes,
    estado: estadoPorRiesgo(riesgo),
    beta: p.beta,
    eta: p.eta,
    horizonteKm,
    horizonteDias: kmDia ? HORIZONTE_DIAS : null,
    riesgoProximo: conSintoma(probFallaProximos(uso, horizonteKm, p.beta, p.eta)),
    diasRestantes: kmDia ? Math.round(kmRestantes / kmDia) : null,
  };
}

/** Más de este tiempo atrás no se mira para calcular el ritmo del bus. */
export const DIAS_RITMO = 30;

/**
 * Km por día del bus en los últimos 30 días. Si empezó a usar la app hace menos,
 * se divide para los días que lleva, no para 30; si no, el ritmo saldría muy bajo.
 */
export function ritmoDiario(km: number, primerTurno: Date, ahora = new Date()): number | null {
  if (!(km > 0)) return null;
  const dias = Math.ceil((ahora.getTime() - primerTurno.getTime()) / 86_400_000);
  return Number((km / Math.min(DIAS_RITMO, Math.max(1, dias))).toFixed(1));
}

/** Km que faltan para que un sistema en serie llegue a un riesgo dado (sin contar síntomas). */
export function kmParaRiesgoSerie(riesgo: number, partes: { kmUso: number; beta: number; eta: number }[]): number {
  if (!partes.length) return 0;
  const meta = -Math.log(1 - riesgo);
  const desgaste = (x: number) => partes.reduce((s, p) => s + Math.pow((p.kmUso + x) / p.eta, p.beta), 0);
  if (desgaste(0) >= meta) return 0;
  let bajo = 0;
  let alto = 1000;
  while (desgaste(alto) < meta) alto *= 2;
  for (let i = 0; i < 50; i++) {
    const medio = (bajo + alto) / 2;
    if (desgaste(medio) < meta) bajo = medio;
    else alto = medio;
  }
  return alto;
}

/** El estado del bus es el de su pieza más comprometida. */
export function estadoBus(riesgos: number[]): Estado {
  return estadoPorRiesgo(riesgos.length ? Math.max(...riesgos) : 0);
}
// ============================================================================
// EXTENSIÓN: DESGLOSE POR SISTEMA EN SERIE (ej. Sistema de Frenos -> sub-piezas)
// ============================================================================

export interface SubPiezaEvaluada {
  clave: string;
  nombre: string;
  resultado: ResultadoPieza;
}

export interface ResultadoSistema {
  riesgoSistema: number;
  confiabilidadSistema: number;
  estado: Estado;
  subPiezaCritica: SubPiezaEvaluada | null;
  subPiezas: SubPiezaEvaluada[];
}

export function evaluarSistemaEnSerie(
  subPiezas: SubPiezaEvaluada[],
): ResultadoSistema {
  if (subPiezas.length === 0) {
    return {
      riesgoSistema: 0,
      confiabilidadSistema: 1,
      estado: 'OPTIMO',
      subPiezaCritica: null,
      subPiezas: [],
    };
  }

  const confiabilidadSistema = subPiezas.reduce(
    (acc, sp) => acc * (1 - sp.resultado.riesgo),
    1,
  );
  const riesgoSistema = 1 - confiabilidadSistema;

  const subPiezaCritica = [...subPiezas].sort(
    (a, b) => b.resultado.riesgo - a.resultado.riesgo,
  )[0];

  return {
    riesgoSistema,
    confiabilidadSistema,
    estado: estadoPorRiesgo(riesgoSistema),
    subPiezaCritica,
    subPiezas,
  };
}
