import { retrasoMinutos } from './chofer.service';

describe('Puntualidad de cada vuelta', () => {
  const dia = new Date('2026-12-22T00:00:00.000Z'); // hoja del martes 22 de diciembre

  it('salir 6:41 cuando la hoja dice 6:38 son 3 minutos tarde (hora de Ecuador)', () => {
    expect(retrasoMinutos(dia, '6:38', new Date('2026-12-22T11:41:00.000Z'))).toBe(3);
  });

  it('salir antes da minutos negativos y sin hora programada no calcula', () => {
    expect(retrasoMinutos(dia, '20:01', new Date('2026-12-23T00:56:00.000Z'))).toBe(-5);
    expect(retrasoMinutos(dia, '', new Date())).toBeNull();
  });
});
