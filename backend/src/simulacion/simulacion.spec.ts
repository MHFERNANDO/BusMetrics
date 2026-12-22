import { ajustarEta } from '../riesgo/riesgo';
import { aleatorio, ETA_REAL, simularBus, vidaWeibull } from './simulacion';

const FRENOS = { clave: 'FRENOS', nombre: 'Frenos', beta: 2.4, eta: 16000 };

describe('Simulación de mantenimientos', () => {
  it('la vida sorteada tiene la mediana de la Weibull', () => {
    const azar = aleatorio(7);
    const vidas = Array.from({ length: 4000 }, () => vidaWeibull(2.4, 16000, azar())).sort((a, b) => a - b);
    const mediana = 16000 * Math.pow(Math.log(2), 1 / 2.4);
    expect(vidas[2000]).toBeGreaterThan(mediana * 0.96);
    expect(vidas[2000]).toBeLessThan(mediana * 1.04);
  });

  it('con la misma semilla da los mismos datos', () => {
    expect(simularBus([FRENOS], 100000, aleatorio(3))).toEqual(simularBus([FRENOS], 100000, aleatorio(3)));
  });

  it('con muchos datos simulados el modelo se acerca al η real y no al catálogo', () => {
    const azar = aleatorio(11);
    const obs = Array.from({ length: 12 }, () => simularBus([FRENOS], 300000, azar)).flat()
      .map((m) => ({ km: m.kmPieza, falla: m.tipo === 'CORRECTIVO' }));
    const a = ajustarEta(2.4, 16000, obs);
    expect(Math.abs(a.eta - ETA_REAL.FRENOS)).toBeLessThan(Math.abs(a.eta - 16000));
    expect(Math.abs(a.eta - ETA_REAL.FRENOS) / ETA_REAL.FRENOS).toBeLessThan(0.06);
  });
});
