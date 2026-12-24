import { PlanService } from './plan.service';
import { cotizar, MAX_BUSES_PLAN } from './precios';

function servicio(busesPlan: number, activos: number) {
  const prisma = {
    empresa: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 1, busesPlan, planEstado: 'PENDIENTE_PAGO' }),
      update: jest.fn().mockResolvedValue({}),
    },
    bus: { count: jest.fn().mockResolvedValue(activos) },
  };
  return { s: new PlanService(prisma as any), prisma };
}

describe('PlanService', () => {
  it('cobra por bus: 3 buses son $45 el primer mes y $66 desde el segundo', async () => {
    const { s } = servicio(3, 1);
    expect(await s.resumen(1)).toMatchObject({ buses: 3, busesActivos: 1, totalPrimerMes: 45, totalMensual: 66 });
  });

  it('aplica el precio del tramo: 1 bus $25, de 2 a 4 $22 y desde 5 $20', () => {
    expect([1, 2, 4, 5, 20].map((n) => cotizar(n).precioMensual)).toEqual([25, 22, 22, 20, 20]);
    expect([1, 2, 5].map((n) => cotizar(n).totalMensual)).toEqual([25, 44, 100]);
  });

  it('agregar un bus siempre sube el total del mes', () => {
    for (let n = 1; n < MAX_BUSES_PLAN; n++) {
      expect(cotizar(n + 1).totalMensual).toBeGreaterThan(cotizar(n).totalMensual);
    }
  });

  it('no deja agregar un bus más de los que cubre el plan', async () => {
    await expect(servicio(1, 1).s.verificarCupo(1)).rejects.toThrow('Su plan cubre 1 bus');
    await expect(servicio(2, 1).s.verificarCupo(1)).resolves.toBeUndefined();
  });

  it('no deja bajar el plan por debajo de los buses activos', async () => {
    const { s, prisma } = servicio(3, 3);
    await expect(s.cambiar(1, 2)).rejects.toThrow('Tiene 3 buses activos');
    expect(prisma.empresa.update).not.toHaveBeenCalled();
  });
});
