import { createVerify, generateKeyPairSync } from 'crypto';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { AvisosService } from './avisos.service';
import { FirebaseService } from './firebase.service';
import { enLista, VigilanteService } from './vigilante.service';

const respuesta = (status: number, cuerpo: unknown) => ({
  ok: status < 300, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo),
});

describe('Envío por Firebase', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const original = global.fetch;
  afterEach(() => {
    global.fetch = original;
    delete process.env.FIREBASE_CLAVE;
  });

  it('firma bien, manda al canal "avisos" y separa los celulares que ya no existen', async () => {
    const ruta = join(mkdtempSync(join(tmpdir(), 'fb-')), 'clave.json');
    writeFileSync(ruta, JSON.stringify({
      project_id: 'busmetrics', client_email: 'x@busmetrics.iam', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    }));
    process.env.FIREBASE_CLAVE = ruta;
    const llamadas: { url: string; init: any }[] = [];
    global.fetch = (async (url: string, init: any) => {
      llamadas.push({ url, init });
      if (url.includes('oauth2')) return respuesta(200, { access_token: 'acceso', expires_in: 3600 });
      return JSON.parse(init.body).message.token === 'viejo'
        ? respuesta(404, { error: { details: [{ errorCode: 'UNREGISTERED' }] } })
        : respuesta(200, { name: 'ok' });
    }) as any;

    const s = new FirebaseService();
    expect(await s.enviar(['bueno', 'viejo'], { titulo: 'T', cuerpo: 'C', ruta: '/panel/buses/1' })).toEqual({ enviados: 1, vencidos: ['viejo'] });
    await s.enviar(['bueno'], { titulo: 'T', cuerpo: 'C' });

    const [cab, cuerpo, firma] = llamadas[0].init.body.get('assertion').split('.');
    expect(createVerify('RSA-SHA256').update(`${cab}.${cuerpo}`).verify(publicKey, firma, 'base64url')).toBe(true);
    expect(llamadas.filter((l) => l.url.includes('oauth2'))).toHaveLength(1); // el acceso se reutiliza
    expect(llamadas[1].url).toBe('https://fcm.googleapis.com/v1/projects/busmetrics/messages:send');
    const { message } = JSON.parse(llamadas[1].init.body);
    expect(message).toMatchObject({ data: { ruta: '/panel/buses/1' }, android: { priority: 'HIGH', notification: { channel_id: 'avisos' } } });
  });
});

describe('Avisos', () => {
  it('un fallo de Firebase no rompe lo que originó el aviso', async () => {
    const prisma: any = {
      aviso: { createManyAndReturn: async () => [{ usuarioId: 1 }] },
      dispositivo: { findMany: async () => [{ token: 'a' }] },
    };
    const s = new AvisosService(prisma, { enviar: async () => { throw new Error('sin internet'); } } as any);
    await expect(s.notificar([1], { tipo: 'PRUEBA', titulo: 'T', cuerpo: 'C' })).resolves.toBe(0);
  });

  it('avisa solo cuando el bus empeora', async () => {
    let guardado = 'OPTIMO';
    const enviados: string[] = [];
    const prisma: any = {
      bus: {
        findUniqueOrThrow: async () => ({ estadoAvisado: guardado }),
        updateMany: async ({ where, data }: any) => {
          if (where.estadoAvisado !== guardado) return { count: 0 };
          guardado = data.estadoAvisado;
          return { count: 1 };
        },
      },
    };
    const v = new VigilanteService(prisma, {} as any, { notificarPropietarios: async (_: number, a: any) => enviados.push(a.titulo) } as any);
    const bus = (estado: string, riesgo: number) => ({ id: 1, codigo: 'BUS-01', estado, piezas: [{ nombre: 'Frenos', riesgo }] }) as any;
    for (const [e, r] of [['OPTIMO', 0.1], ['PREVENTIVO', 0.45], ['PREVENTIVO', 0.5], ['CRITICO', 0.74], ['OPTIMO', 0], ['PREVENTIVO', 0.41]] as const) {
      await v.revisarBus(1, bus(e, r));
    }
    expect(enviados).toEqual(['BUS-01: programe una revisión', 'Mande el BUS-01 al taller', 'BUS-01: programe una revisión']);
  });

  it('junta los códigos en una frase', () => {
    expect(enLista(['A'])).toBe('A');
    expect(enLista(['A', 'B'])).toBe('A y B');
    expect(enLista(['A', 'B', 'C', 'D'])).toBe('A, B y 2 más');
  });
});
