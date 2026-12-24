import { Pieza } from '@prisma/client';
import { RiesgoService, saludVisible } from './riesgo.service';

const pieza = (id: number, clave: string, beta: number, eta: number, padre: number | null, peso = 0.8, conSintoma = false) =>
  ({
    id, clave, nombre: clave, beta, eta, sistemaPadreId: padre, pesoCritico: peso,
    sintoma: conSintoma ? 'VIBRACION_FRENOS' : null,
    pSintomaFalla: conSintoma ? 0.85 : null,
    pSintomaSinFalla: conSintoma ? 0.29 : null,
  }) as Pieza;

// Los mismos valores del seed
const FRENOS = [
  pieza(1, 'FRENOS', 2.4, 16000, null, 1, true),
  pieza(5, 'FRENOS_PASTILLAS', 2.4, 16000, 1, 1, true),
  pieza(6, 'FRENOS_DISCOS', 2.7, 140000, 1, 0.9),
  pieza(7, 'FRENOS_SECADOR', 2.5, 80000, 1, 0.8),
  pieza(8, 'FRENOS_VALVULAS', 2.0, 120000, 1, 0.9),
];
const HISTORIAL = [
  ['CORRECTIVO', 15800], ['PREVENTIVO', 13500], ['CORRECTIVO', 17200],
  ['CORRECTIVO', 14900], ['PREVENTIVO', 14200], ['CORRECTIVO', 16600],
].map(([tipo, kmPieza]) => ({ piezaId: 1, tipo, kmPieza }));

const servicio = (piezas: Pieza[], cambios: unknown[] = []) =>
  new RiesgoService({
    pieza: { findMany: async () => piezas },
    mantenimiento: { findMany: async () => cambios },
  } as any);

const bus = (piezas: Pieza[], kmTotal: number, sintoma = false, cambio: Record<number, number> = {}) =>
  ({
    id: 1, codigo: 'BUS-01', placa: null, linea: null, kmTotal,
    piezas: piezas.map((p) => ({ piezaId: p.id, pieza: p, kmAlCambio: cambio[p.id] ?? 0 })),
    reportes: sintoma ? [{ sintoma: 'VIBRACION_FRENOS', atendido: false, kmBus: kmTotal }] : [],
  }) as any;

describe('Riesgo de un sistema con sub-piezas (BUS-01, 14.500 km)', () => {
  it('mantiene la alerta del informe: preventivo, y crítico si el chofer reporta vibración', async () => {
    const s = servicio(FRENOS, HISTORIAL);
    const ajustes = await s.ajustes(1);
    const normal = s.calcular(bus(FRENOS, 14500), ajustes).piezas[0];
    const vibra = s.calcular(bus(FRENOS, 14500, true), ajustes).piezas[0];
    expect(normal.estado).toBe('PREVENTIVO');
    expect(normal.riesgo).toBeCloseTo(0.49, 1);
    expect(vibra.estado).toBe('CRITICO');
    expect(vibra.kmRestantes).toBe(0);
    expect(vibra.riesgoBase).toBeCloseTo(normal.riesgo, 6);
    expect(normal.subPiezaCritica?.clave).toBe('FRENOS_PASTILLAS');
  });

  it('los cambios registrados al sistema completo enseñan a su parte principal', async () => {
    const ajustes = await servicio(FRENOS, HISTORIAL).ajustes(1);
    expect(ajustes.get(5)!.observaciones).toBe(6);
    expect(ajustes.get(6)!.observaciones).toBe(0);
  });

  it('un ajuste periódico (peso 0) se muestra pero no sube el riesgo del sistema', () => {
    const llantas = [
      pieza(4, 'NEU', 2.6, 40000, null),
      pieza(9, 'IZQ', 2.6, 40000, 4, 1),
      pieza(10, 'ALINEACION', 2.0, 20000, 4, 0),
    ];
    const r = servicio(llantas).calcular(bus(llantas, 14500)).piezas[0];
    expect(r.subPiezas).toHaveLength(2);
    expect(r.subPiezaCritica?.clave).toBe('IZQ');
    expect(r.riesgo).toBeLessThan(0.1);
  });

  it('lo que sale por la API no lleva parámetros del modelo', async () => {
    const s = servicio(FRENOS, HISTORIAL);
    const texto = JSON.stringify(saludVisible(s.calcular(bus(FRENOS, 14500, true), await s.ajustes(1))));
    expect(texto).toContain('subPiezas');
    for (const c of ['beta', 'eta', 'modelo', 'riesgoBase', 'pSintoma', 'pesoCritico', 'clave']) {
      expect(texto).not.toContain(`"${c}`);
    }
  });
});
