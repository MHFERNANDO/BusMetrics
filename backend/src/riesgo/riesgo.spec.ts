import { bayesPosterior, evaluarPieza, weibullFalla } from './riesgo';

describe('Motor de riesgo (caso del informe, frenos BUS-01)', () => {
  it('Weibull da 54.6 % a 14,500 km', () => {
    expect(weibullFalla(14500, 2.4, 16000)).toBeCloseTo(0.546, 3);
  });

  it('Bayes con vibración sube a 77.9 %', () => {
    expect(bayesPosterior(0.546, 0.85, 0.29)).toBeCloseTo(0.779, 3);
  });

  it('con síntoma pasa a CRITICO y sin síntoma queda PREVENTIVO', () => {
    const p = { beta: 2.4, eta: 16000, pSintomaFalla: 0.85, pSintomaSinFalla: 0.29 };
    expect(evaluarPieza(14500, p, false).estado).toBe('PREVENTIVO');
    expect(evaluarPieza(14500, p, true).estado).toBe('CRITICO');
    expect(evaluarPieza(14500, p, true).kmRestantes).toBe(0);
  });

  it('pieza recién cambiada no tiene riesgo', () => {
    expect(evaluarPieza(0, { beta: 2, eta: 30000 }, false).riesgo).toBe(0);
  });
});
