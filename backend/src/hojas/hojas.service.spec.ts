import { HojasService } from './hojas.service';
import { LectorFotoService } from './lector-foto.service';

/** Prisma falso: solo lo que usa el servicio en estas pruebas. */
function prismaFalso() {
  const upserts: any[] = [];
  return {
    upserts,
    bus: { findFirst: jest.fn().mockResolvedValue({ id: 1, empresaId: 1, codigo: '088' }) },
    usuario: { findFirst: jest.fn().mockResolvedValue({ id: 5 }) },
    hojaRuta: {
      upsert: jest.fn((args) => {
        upserts.push(args);
        return { id: 1, busId: 1, fecha: args.create.fecha, ...args.create, ...args.update };
      }),
    },
    $transaction: jest.fn((ops: any[]) => Promise.all(ops)),
  };
}

describe('HojasService', () => {
  it('limpia lo que devuelve la lectura de la foto', async () => {
    const lector = {
      leer: jest.fn().mockResolvedValue({
        codigoBus: '088',
        hojas: [
          {
            fecha: '2026-12-22', ruta: ' SALESIANOS - GAPAL (82%) ', descansa: false,
            paradas: ['Salida Salesianos', 'Llegada Gapal', ''],
            vueltas: [['06:38', '7:28', 'x'], ['8.54', '25:00'], ['', '']],
          },
          { fecha: '2026-12-23', ruta: 'SALESIANOS - GAPAL', descansa: true, paradas: ['A'], vueltas: [['1:00']] },
          { fecha: 'miércoles', ruta: 'mal', descansa: false, paradas: [], vueltas: [] },
        ],
      }),
    } as unknown as LectorFotoService;
    const s = new HojasService(prismaFalso() as any, lector);

    const r = await s.leerFoto('data:image/jpeg;base64,AAAA', 'image/jpeg');

    expect(lector.leer).toHaveBeenCalledWith('AAAA', 'image/jpeg');
    expect(r.codigoBus).toBe('088');
    expect(r.hojas).toHaveLength(2); // la fecha inválida se descarta
    expect(r.hojas[0].ruta).toBe('SALESIANOS - GAPAL (82%)');
    expect(r.hojas[0].paradas).toEqual(['Salida Salesianos', 'Llegada Gapal']);
    // 06:38 -> 6:38, 8.54 -> 8:54, horas imposibles quedan vacías, la vuelta vacía se quita
    expect(r.hojas[0].vueltas).toEqual([['6:38', '7:28'], ['8:54', '']]);
    expect(r.hojas[1]).toMatchObject({ descansa: true, paradas: [], vueltas: [] });
  });

  it('al guardar respeta el chofer del día si no se envía', async () => {
    const prisma = prismaFalso();
    const s = new HojasService(prisma as any, {} as LectorFotoService);

    await s.guardar(1, {
      busId: 1,
      hojas: [
        { fecha: '2026-12-22', ruta: 'Línea 22', descansa: false, paradas: ['A', 'B'], vueltas: [['6:00', '6:40']] },
        { fecha: '2026-12-24', ruta: 'Línea 100', descansa: false, paradas: ['A'], vueltas: [['5:40']], choferId: 5 },
      ],
    });

    expect(prisma.upserts[0].update).not.toHaveProperty('choferId');
    expect(prisma.upserts[0].create.choferId).toBeNull();
    expect(prisma.upserts[1].update.choferId).toBe(5);
    expect(prisma.upserts[0].where.busId_fecha.fecha.toISOString()).toBe('2026-12-22T00:00:00.000Z');
  });

  it('no deja guardar el mismo día dos veces', async () => {
    const s = new HojasService(prismaFalso() as any, {} as LectorFotoService);
    const hoja = { fecha: '2026-12-22', ruta: 'X', descansa: false, paradas: ['A'], vueltas: [['6:00']] };
    await expect(s.guardar(1, { busId: 1, hojas: [hoja, { ...hoja }] })).rejects.toThrow('repetido');
  });
});
