/**
 * Generador de mantenimientos simulados para probar y analizar el modelo.
 * Funciones puras: no tocan la base de datos (eso lo hace prisma/simular.ts).
 *
 * Para cada pieza se sortea su vida real con una Weibull "verdadera" (que el modelo no conoce)
 * y se aplica la política del taller: cambiarla de forma preventiva cuando llega al 70 % según
 * el catálogo. Si se daña antes, es un correctivo. Así el modelo tiene que descubrir el η real.
 */

export interface PiezaSim {
  clave: string;
  nombre: string;
  beta: number;
  eta: number; // del catálogo
}

export interface MantenimientoSim {
  clave: string;
  tipo: 'PREVENTIVO' | 'CORRECTIVO';
  kmBus: number;
  kmPieza: number;
  descripcion: string;
  repuesto: string;
  costo: number;
}

/** Vida característica real de cada pieza en la flota simulada (distinta del catálogo a propósito). */
export const ETA_REAL: Record<string, number> = {
  FRENOS: 14500,
  VALVULAS_AIRE: 31000,
  EMBRAGUE: 41000,
  NEUMATICOS_DEL: 43000,
};

const DETALLE: Record<string, { falla: string[]; prev: string; repuesto: string; costo: [number, number] }> = {
  FRENOS: {
    falla: ['Vibración fuerte al frenar', 'Zapatas gastadas hasta el remache', 'Frenos sin fuerza en bajada'],
    prev: 'Cambio preventivo de zapatas', repuesto: 'Juego de zapatas', costo: [170, 230],
  },
  VALVULAS_AIRE: {
    falla: ['Fuga de aire en válvula de freno', 'Pérdida de presión, el bus no arrancaba'],
    prev: 'Cambio preventivo de válvula relé', repuesto: 'Válvula relé', costo: [95, 140],
  },
  EMBRAGUE: {
    falla: ['Embrague patinaba en subidas', 'Pedal de embrague duro, no entraban los cambios'],
    prev: 'Cambio de embrague en mantenimiento mayor', repuesto: 'Kit de embrague', costo: [400, 520],
  },
  NEUMATICOS_DEL: {
    falla: ['Llanta reventada en ruta', 'Llanta con corte lateral'],
    prev: 'Cambio de llantas por labrado bajo', repuesto: 'Dos llantas delanteras', costo: [650, 760],
  },
};

/** Generador pseudoaleatorio con semilla (mulberry32), para poder repetir una simulación. */
export function aleatorio(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Vida sorteada de una Weibull(β, η) por el método de la inversa: T = η·(−ln U)^(1/β). */
export function vidaWeibull(beta: number, eta: number, u: number) {
  return eta * Math.pow(-Math.log(1 - u), 1 / beta);
}

const kmAl70 = (beta: number, eta: number) => eta * Math.pow(-Math.log(0.3), 1 / beta);

/** Simula todos los cambios de cada pieza de un bus durante kmTotales km. */
export function simularBus(piezas: PiezaSim[], kmTotales: number, azar: () => number): MantenimientoSim[] {
  const salida: MantenimientoSim[] = [];
  for (const p of piezas) {
    const etaReal = ETA_REAL[p.clave] ?? p.eta;
    const d = DETALLE[p.clave] ?? { falla: ['Falla en ruta'], prev: 'Cambio preventivo', repuesto: 'Repuesto', costo: [100, 200] as [number, number] };
    const limitePreventivo = kmAl70(p.beta, p.eta);
    let km = 0;
    while (true) {
      const vida = vidaWeibull(p.beta, etaReal, azar());
      // Pequeña variación en cuándo el taller hace el preventivo (no siempre al km exacto)
      const preventivo = limitePreventivo * (0.9 + azar() * 0.2);
      const falla = vida < preventivo;
      const dura = Math.round(falla ? vida : preventivo);
      if (km + dura > kmTotales) break;
      km += dura;
      const base = d.costo[0] + azar() * (d.costo[1] - d.costo[0]);
      salida.push({
        clave: p.clave,
        tipo: falla ? 'CORRECTIVO' : 'PREVENTIVO',
        kmBus: km,
        kmPieza: dura,
        descripcion: `[Simulado] ${falla ? d.falla[Math.floor(azar() * d.falla.length)] : d.prev}`,
        repuesto: d.repuesto,
        // Un correctivo cuesta más: repuesto urgente, mano de obra y la grúa o parada en ruta ($50)
        costo: Math.round((falla ? base * 1.15 + 50 : base) * 100) / 100,
      });
    }
  }
  return salida.sort((a, b) => a.kmBus - b.kmBus);
}

/** Arreglos menores que no cambian piezas del modelo (aceite, filtros, luces…). */
export const MENORES: { tipo: 'PREVENTIVO' | 'CORRECTIVO'; descripcion: string; repuesto: string | null; costo: [number, number] }[] = [
  { tipo: 'PREVENTIVO', descripcion: 'Cambio de aceite de motor y filtro', repuesto: 'Aceite 15W40 y filtro', costo: [55, 75] },
  { tipo: 'PREVENTIVO', descripcion: 'Cambio de filtros de aire', repuesto: 'Filtro de aire', costo: [40, 65] },
  { tipo: 'PREVENTIVO', descripcion: 'Engrase general y ajuste de pernos', repuesto: null, costo: [10, 25] },
  { tipo: 'CORRECTIVO', descripcion: 'Cambio de faro posterior', repuesto: 'Faro posterior', costo: [45, 80] },
  { tipo: 'CORRECTIVO', descripcion: 'Bisagra de puerta delantera', repuesto: 'Bisagra', costo: [25, 45] },
  { tipo: 'CORRECTIVO', descripcion: 'Arreglo de pito', repuesto: 'Relé de pito', costo: [8, 15] },
];
