import { ajustarEta, bayesPosterior, evaluarPieza, kmParaRiesgo, kmParaRiesgoSerie, probFallaProximos, ritmoDiario, weibullFalla } from './riesgo';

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

describe('Aprendizaje de η con el historial del taller', () => {
  it('sin historial deja el η del catálogo (el caso del informe no cambia)', () => {
    const a = ajustarEta(2.4, 16000, []);
    expect(a.eta).toBeCloseTo(16000, 6);
    expect(a.confianza).toBe('CATALOGO');
  });

  it('fallas tempranas bajan η y piezas que aguantan lo suben', () => {
    const tempranas = ajustarEta(2.4, 16000, [10000, 10500, 9800].map((km) => ({ km, falla: true })));
    expect(tempranas.eta).toBeLessThan(14000);
    expect(tempranas.confianza).toBe('MEDIA');

    const aguantan = ajustarEta(2.4, 16000, [{ km: 22000, falla: false }, { km: 21000, falla: false }]);
    expect(aguantan.eta).toBeGreaterThan(16000);
    expect(aguantan.fallas).toBe(0);
  });

  it('con muchos datos se acerca al estimador de máxima verosimilitud', () => {
    // 40 fallas exactamente en 12,000 km: el MLE de η con β fijo es 12,000
    const a = ajustarEta(2.4, 16000, Array.from({ length: 40 }, () => ({ km: 12000, falla: true })));
    expect(a.eta).toBeGreaterThan(12000);
    expect(a.eta).toBeLessThan(12700);
    expect(a.confianza).toBe('ALTA');
  });
});

describe('Probabilidad de falla en los próximos km', () => {
  it('es condicional: cuenta solo el tramo que falta', () => {
    // Desde 14,500 km, 4,500 km más (150 km/día x 30 días)
    const p = probFallaProximos(14500, 4500, 2.4, 16000);
    const directa = (weibullFalla(19000, 2.4, 16000) - weibullFalla(14500, 2.4, 16000)) / (1 - weibullFalla(14500, 2.4, 16000));
    expect(p).toBeCloseTo(directa, 10);
    expect(p).toBeGreaterThan(0.5);
  });

  it('evaluarPieza calcula días restantes con el ritmo del bus', () => {
    const r = evaluarPieza(10000, { beta: 2.4, eta: 16000 }, false, { kmDia: 150 });
    expect(r.horizonteKm).toBe(4500);
    expect(r.diasRestantes).toBe(Math.round(r.kmRestantes / 150));
    const sinRitmo = evaluarPieza(10000, { beta: 2.4, eta: 16000 }, false);
    expect(sinRitmo.horizonteDias).toBeNull();
    expect(sinRitmo.horizonteKm).toBe(3000);
  });
});

describe('Ritmo del bus y sistemas en serie', () => {
  const ahora = new Date('2026-12-24T12:00:00Z');
  const hace = (dias: number) => new Date(ahora.getTime() - dias * 86_400_000);

  it('un bus con 3 días de uso no se divide para 30', () => {
    expect(ritmoDiario(450, hace(3), ahora)).toBe(150);
    expect(ritmoDiario(4500, hace(200), ahora)).toBe(150);
    expect(ritmoDiario(0, hace(3), ahora)).toBeNull();
  });

  it('una sola parte da lo mismo que la fórmula directa, y dos partes llegan antes al 70 %', () => {
    const p = { kmUso: 5000, beta: 2.4, eta: 16000 };
    const sola = kmParaRiesgoSerie(0.7, [p]);
    expect(sola).toBeCloseTo(kmParaRiesgo(0.7, 2.4, 16000) - 5000, 3);
    expect(kmParaRiesgoSerie(0.7, [p, p])).toBeLessThan(sola);
    expect(kmParaRiesgoSerie(0.7, [{ ...p, kmUso: 30000 }])).toBe(0);
  });
});
