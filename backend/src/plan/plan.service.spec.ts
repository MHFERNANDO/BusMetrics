import { PlanService } from './plan.service';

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
  it('cobra por bus: 3 buses son $60 el primer mes y $150 desde el segundo', async () => {
    const { s } = servicio(3, 1);
    expect(await s.resumen(1)).toMatchObject({ buses: 3, busesActivos: 1, totalPrimerMes: 60, totalMensual: 150 });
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
