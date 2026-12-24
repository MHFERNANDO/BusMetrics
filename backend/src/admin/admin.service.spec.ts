import { AdminService } from './admin.service';

const PASTILLAS = { id: 5, sistemaPadreId: 1, pesoCritico: 1 };
const DISCOS = { id: 6, sistemaPadreId: 1, pesoCritico: 0.9 };

function prismaFalso() {
  const p: any = {
    bus: {
      findFirst: jest.fn().mockResolvedValue({ id: 1, empresaId: 1, kmTotal: 40000 }),
      update: jest.fn().mockResolvedValue({}),
    },
    pieza: {
      findUnique: jest.fn(async ({ where }: any) => ({ id: where.id, sintoma: 'VIBRACION_FRENOS' })),
      findMany: jest.fn(async ({ where }: any) => (where.sistemaPadreId === 1 ? [PASTILLAS, DISCOS] : [])),
    },
    busPieza: {
      findUnique: jest.fn().mockResolvedValue({ kmAlCambio: 25000 }),
      upsert: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    mantenimiento: { create: jest.fn(async ({ data }: any) => data), updateMany: jest.fn() },
    reporte: { updateMany: jest.fn() },
    turno: { updateMany: jest.fn() },
  };
  p.$transaction = (f: any) => f(p);
  return p;
}
const servicio = (p: any) => new AdminService(p, {} as any, {} as any);
const cambio = { busId: 1, tipo: 'CORRECTIVO' as const, descripcion: 'Cambio de zapatas', costo: 200 };

describe('AdminService', () => {
  it('cambiar un sistema completo reinicia todas sus partes', async () => {
    const p = prismaFalso();
    const m: any = await servicio(p).crearMantenimiento(1, 1, { ...cambio, piezaId: 1, taller: ' Taller Pérez ' });
    expect(p.busPieza.upsert.mock.calls.map(([a]: any) => a.create.piezaId)).toEqual([1, 5, 6]);
    expect(p.busPieza.findUnique.mock.calls[0][0].where.busId_piezaId.piezaId).toBe(5); // mide la parte principal
    expect(m).toMatchObject({ kmPieza: 15000, taller: 'Taller Pérez', proveedor: null });
  });

  it('cambiar una sola parte no toca las demás', async () => {
    const p = prismaFalso();
    await servicio(p).crearMantenimiento(1, 1, { ...cambio, piezaId: 6 });
    expect(p.busPieza.upsert.mock.calls.map(([a]: any) => a.create.piezaId)).toEqual([6]);
  });

  it('corregir el odómetro mueve todo a la nueva escala y conserva el uso de las piezas', async () => {
    const p = prismaFalso();
    await servicio(p).editarBus(1, 1, { kmTotal: 250000 });
    const mover = { increment: 210000 };
    expect(p.bus.update.mock.calls[0][0].data.kmTotal).toEqual(mover);
    expect(p.busPieza.updateMany.mock.calls[0][0].data.kmAlCambio).toEqual(mover);
    expect(p.turno.updateMany.mock.calls[0][0]).toEqual({ where: { busId: 1, fin: null }, data: { odometroInicio: mover } });
  });
});
