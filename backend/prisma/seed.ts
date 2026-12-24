/**
 * Datos de prueba: una cooperativa, un administrador, dos choferes,
 * las piezas base del informe, las sub-piezas de frenos y BUS-01 a BUS-04.
 * Ejecutar con: npx prisma db seed
 */

import { PrismaClient, Sintoma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PIEZAS = [
  // Parámetros del informe y del prototipo. Recalibrar con datos reales de las flotas.
  {
    clave: 'FRENOS',
    nombre: 'Frenos y zapatas',
    beta: 2.4,
    eta: 16000,
    sintoma: 'VIBRACION_FRENOS' as Sintoma,
    pSintomaFalla: 0.85,
    pSintomaSinFalla: 0.29,
  },
  {
    clave: 'VALVULAS_AIRE',
    nombre: 'Válvulas de aire',
    beta: 2.0,
    eta: 30000,
    sintoma: 'FUGA_AIRE' as Sintoma,
    pSintomaFalla: 0.85,
    pSintomaSinFalla: 0.29,
  },
  {
    clave: 'EMBRAGUE',
    nombre: 'Embrague',
    beta: 2.2,
    eta: 45000,
    sintoma: null,
    pSintomaFalla: null,
    pSintomaSinFalla: null,
  },
  {
    clave: 'NEUMATICOS_DEL',
    nombre: 'Neumáticos delanteros',
    beta: 2.6,
    eta: 40000,
    sintoma: null,
    pSintomaFalla: null,
    pSintomaSinFalla: null,
  },
];

// Sub-piezas agrupadas por la clave de su sistema. El riesgo del sistema sale de ellas, en serie.
// La de mayor pesoCritico es la parte principal: aprende de los cambios registrados al sistema completo.
// pesoCritico 0 = ajuste periódico: se muestra, pero no suma al riesgo del sistema.
// Las zapatas usan el η del informe para frenos (16.000 km); así el BUS-01 mantiene su alerta.
const SUBPIEZAS_POR_PADRE: Record<
  string,
  {
    clave: string;
    nombre: string;
    beta: number;
    eta: number;
    sintoma: Sintoma | null;
    pSintomaFalla: number | null;
    pSintomaSinFalla: number | null;
    pesoCritico: number;
  }[]
> = {
    FRENOS: [
    { clave: 'FRENOS_PASTILLAS', nombre: 'Pastillas y zapatas', beta: 2.4, eta: 16000, sintoma: 'VIBRACION_FRENOS', pSintomaFalla: 0.85, pSintomaSinFalla: 0.29, pesoCritico: 1.0 },
    { clave: 'FRENOS_DISCOS', nombre: 'Discos y tambores', beta: 2.7, eta: 140000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0.9 },
    { clave: 'FRENOS_SECADOR', nombre: 'Cartucho secador de aire', beta: 2.5, eta: 80000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0.8 },
    { clave: 'FRENOS_VALVULAS', nombre: 'Válvulas y mangueras de freno', beta: 2.0, eta: 120000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0.9 },
  ],
  VALVULAS_AIRE: [
    { clave: 'VALV_RELE', nombre: 'Válvula relé', beta: 2.0, eta: 35000, sintoma: 'FUGA_AIRE', pSintomaFalla: 0.85, pSintomaSinFalla: 0.29, pesoCritico: 1.0 },
    { clave: 'VALV_DESCARGA', nombre: 'Válvula de descarga / gobernadora', beta: 2.2, eta: 60000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0.9 },
    { clave: 'VALV_RACORES', nombre: 'Racores y líneas neumáticas', beta: 1.9, eta: 50000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0.8 },
  ],
  EMBRAGUE: [
    { clave: 'EMB_DISCO', nombre: 'Disco de embrague', beta: 2.3, eta: 45000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 1.0 },
    { clave: 'EMB_PRENSA', nombre: 'Prensa / plato opresor', beta: 2.4, eta: 90000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0.9 },
    { clave: 'EMB_RODILLO', nombre: 'Collarín / rodamiento de empuje', beta: 2.1, eta: 70000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0.8 },
  ],
  NEUMATICOS_DEL: [
    { clave: 'NEU_DEL_IZQ', nombre: 'Neumático delantero izquierdo', beta: 2.6, eta: 40000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 1.0 },
    { clave: 'NEU_DEL_DER', nombre: 'Neumático delantero derecho', beta: 2.6, eta: 40000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 1.0 },
    { clave: 'NEU_ALINEACION', nombre: 'Alineación y balanceo', beta: 2.0, eta: 20000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null, pesoCritico: 0 },
  ],
};


const BUSES = [
  { codigo: 'BUS-01', linea: 'Línea 100 Ricaurte – Baños', km: 14500 },
  { codigo: 'BUS-02', linea: 'Línea 27 Sinincay', km: 6200 },
  { codigo: 'BUS-03', linea: 'Línea 100 Ricaurte – Baños', km: 9800 },
  { codigo: 'BUS-04', linea: 'Línea 27 Sinincay', km: 3100 },
];

async function main() {
  // 1. Crear/actualizar piezas principales (sistemas padre)
  for (const p of PIEZAS) {
    await prisma.pieza.upsert({
      where: { clave: p.clave },
      update: { ...p },
      create: { ...p },
    });
  }

  // 2. Crear/actualizar todas las sub-piezas enlazadas a su sistema padre
  for (const [clavePadre, subPiezas] of Object.entries(SUBPIEZAS_POR_PADRE)) {
    const padre = await prisma.pieza.findUniqueOrThrow({ where: { clave: clavePadre } });
    for (const sp of subPiezas) {
      await prisma.pieza.upsert({
        where: { clave: sp.clave },
        update: { ...sp, sistemaPadreId: padre.id },
        create: { ...sp, sistemaPadreId: padre.id },
      });
    }
  }

  const piezas = await prisma.pieza.findMany();

  let empresa = await prisma.empresa.findFirst({ where: { nombre: 'Cooperativa Demo' } });
  if (!empresa) empresa = await prisma.empresa.create({ data: { nombre: 'Cooperativa Demo' } });
  // La cuenta demo paga por sus 4 buses
  empresa = await prisma.empresa.update({
    where: { id: empresa.id },
    data: { busesPlan: BUSES.length, planEstado: 'ACTIVO' },
  });

  const hash = await bcrypt.hash('busmetrics123', 10);
  const usuarios = [
    { email: 'admin@busmetrics.ec', nombre: 'Administrador Demo', rol: 'ADMIN' as const },
    { email: 'luis@busmetrics.ec', nombre: 'Luis Chofer', rol: 'CHOFER' as const },
    { email: 'maria@busmetrics.ec', nombre: 'María Chofer', rol: 'CHOFER' as const },
  ];
  for (const u of usuarios) {
    await prisma.usuario.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: hash, empresaId: empresa.id },
    });
  }

  for (const b of BUSES) {
    const bus = await prisma.bus.upsert({
      where: { empresaId_codigo: { empresaId: empresa.id, codigo: b.codigo } },
      update: {},
      create: { codigo: b.codigo, linea: b.linea, kmTotal: b.km, empresaId: empresa.id },
    });
    for (const p of piezas) {
      await prisma.busPieza.upsert({
        where: { busId_piezaId: { busId: bus.id, piezaId: p.id } },
        update: {},
        // Las piezas arrancan con el km del bus (como en el caso del informe)
        create: { busId: bus.id, piezaId: p.id, kmAlCambio: 0 },
      });
    }
  }

  await sembrarTurnos(empresa.id);
  await sembrarHistorial(empresa.id);
  await sembrarTalleres(empresa.id);
  console.log('Listo. Usuarios: admin@busmetrics.ec / luis@busmetrics.ec / maria@busmetrics.ec, clave: busmetrics123');
}

/** Turnos de ejemplo de esta semana para el BUS-01 (como las hojas impresas de la cooperativa). */
async function sembrarTurnos(empresaId: number) {
  const bus = await prisma.bus.findUniqueOrThrow({ where: { empresaId_codigo: { empresaId, codigo: 'BUS-01' } } });
  const luis = await prisma.usuario.findUniqueOrThrow({ where: { email: 'luis@busmetrics.ec' } });
  const maria = await prisma.usuario.findUniqueOrThrow({ where: { email: 'maria@busmetrics.ec' } });
  if (!bus.choferPlantaId) await prisma.bus.update({ where: { id: bus.id }, data: { choferPlantaId: luis.id } });

  const hoy = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date()) + 'T00:00:00Z');
  const lunes = new Date(hoy);
  lunes.setUTCDate(hoy.getUTCDate() - ((hoy.getUTCDay() + 6) % 7));
  const dia = (n: number) => new Date(lunes.getTime() + n * 86_400_000);

  const gapal = ['Salida Salesianos', 'Llegada Gapal', 'Salida Gapal', 'Llegada Salesianos'];
  const banos = ['Salida Ricaurte', 'Bomba Sindicato', 'Terminal', 'Feria Libre', 'Llega Baños'];
  const turnos = [
    { n: 0, ruta: 'Salesianos – UDA (Línea 22)', paradas: gapal, vueltas: [['6:40', '7:30', '7:40', '8:25']], nota: 'Sale 6:38 de la Y. Reserva.' },
    {
      n: 1,
      ruta: 'Salesianos – Gapal (82%)',
      paradas: gapal,
      vueltas: [
        ['6:38', '7:28', '7:33', '8:18'], ['8:54', '9:44', '9:49', '10:34'], ['11:10', '12:00', '12:05', '12:50'],
        ['13:18', '14:08', '14:13', '14:58'], ['15:41', '16:31', '16:36', '17:21'], ['17:45', '18:35', '18:46', '19:31'],
        ['20:01', '20:49', '20:53', '21:38'],
      ],
    },
    { n: 2, ruta: 'Salesianos – Gapal (82%)', descansa: true },
    {
      n: 3,
      ruta: 'Ricaurte – Baños (Línea 100)',
      paradas: banos,
      vueltas: [
        ['6:57', '7:09', '7:15', '7:35', '7:55'], ['9:39', '9:51', '9:57', '10:17', '10:37'], ['12:16', '12:28', '12:34', '12:54', '13:14'],
        ['14:58', '15:10', '15:16', '15:36', '15:56'], ['17:40', '17:52', '17:58', '18:18', '18:38'],
      ],
      nota: 'ID de ruta 9100',
    },
    {
      n: 4,
      ruta: 'Línea 22 – Viernes 50% Salesianos',
      paradas: gapal,
      vueltas: [
        ['7:38', '8:26', '8:31', '9:14'], ['9:46', '10:34', '10:39', '11:22'], ['11:54', '12:42', '12:47', '13:30'],
      ],
      choferId: maria.id,
    },
    {
      n: 5,
      ruta: 'Línea 22 – Sábado 60% Salesianos',
      paradas: gapal,
      vueltas: [
        ['7:12', '8:02', '8:07', '8:52'], ['9:26', '10:16', '10:21', '11:06'], ['11:38', '12:28', '12:33', '13:18'],
        ['13:50', '14:40', '14:45', '15:30'], ['16:02', '16:52', '16:57', '17:42'], ['18:24', '19:14', '19:15', '20:00'],
      ],
    },
    { n: 6, ruta: 'Línea 22 – Domingo 50%', descansa: true },
  ];
  for (const t of turnos) {
    await prisma.hojaRuta.upsert({
      where: { busId_fecha: { busId: bus.id, fecha: dia(t.n) } },
      update: {},
      create: {
        busId: bus.id,
        fecha: dia(t.n),
        ruta: t.ruta,
        descansa: t.descansa ?? false,
        paradas: t.descansa ? [] : t.paradas ?? [],
        vueltas: t.descansa ? [] : t.vueltas ?? [],
        nota: t.nota,
        choferId: t.choferId ?? null,
      },
    });
  }
}

/**
 * Historial de taller de ejemplo para que el modelo tenga de dónde aprender.
 * La mayor parte es de una unidad anterior ya dada de baja (BUS-00), con las vidas reales
 * de cada pieza; los buses activos solo tienen arreglos menores que no reinician piezas.
 * Solo se crea si la empresa todavía no tiene mantenimientos.
 */
async function sembrarHistorial(empresaId: number) {
  // Bases creadas antes: el BUS-00 traía tres cambios de zapatas a ~38.000 km que contradecían el caso
  // del informe (~16.000 km). Se quitan solo esos tres registros de ejemplo.
  await prisma.mantenimiento.deleteMany({
    where: {
      bus: { empresaId, codigo: 'BUS-00', activo: false },
      pieza: { clave: 'FRENOS_PASTILLAS' },
      descripcion: {
        in: [
          'Pastillas delanteras en el límite de desgaste',
          'Cambio preventivo de pastillas y zapatas',
          'Vibración al frenar en bajada',
        ],
      },
    },
  });
  if (await prisma.mantenimiento.count({ where: { bus: { empresaId } } })) return;
  const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: 'admin@busmetrics.ec' } });
  const piezas = new Map((await prisma.pieza.findMany()).map((p) => [p.clave, p]));

  const viejo = await prisma.bus.upsert({
    where: { empresaId_codigo: { empresaId, codigo: 'BUS-00' } },
    update: {},
    create: { codigo: 'BUS-00', linea: 'Unidad anterior (dada de baja)', kmTotal: 152000, activo: false, empresaId },
  });

  // Vidas en km de cada pieza, en orden. C = falló (correctivo), P = se cambió antes (preventivo)
  const vidas: Record<string, { km: number; t: 'C' | 'P'; desc: string; repuesto: string; costo: number }[]> = {
    FRENOS: [
      { km: 15800, t: 'C', desc: 'Zapatas cristalizadas, el bus vibraba al frenar', repuesto: 'Juego de zapatas delanteras', costo: 250 },
      { km: 13500, t: 'P', desc: 'Cambio de zapatas por desgaste visible', repuesto: 'Juego de zapatas delanteras', costo: 180 },
      { km: 17200, t: 'C', desc: 'Frenos sin fuerza en bajada, se llamó grúa', repuesto: 'Zapatas y rodillos', costo: 290 },
      { km: 14900, t: 'C', desc: 'Zapatas gastadas hasta el remache', repuesto: 'Juego de zapatas delanteras', costo: 240 },
      { km: 14200, t: 'P', desc: 'Cambio preventivo de zapatas posteriores', repuesto: 'Zapatas posteriores', costo: 200 },
      { km: 16600, t: 'C', desc: 'Vibración fuerte al frenar', repuesto: 'Zapatas y tambor rectificado', costo: 310 },
    ],
    FRENOS_DISCOS: [
      { km: 132000, t: 'P', desc: 'Rectificado y cambio de discos por espesor mínimo', repuesto: 'Discos delanteros', costo: 420 },
    ],
    FRENOS_SECADOR: [
      { km: 76000, t: 'P', desc: 'Cambio preventivo de cartucho secador de aire', repuesto: 'Cartucho secador', costo: 95 },
      { km: 82000, t: 'C', desc: 'Presencia de humedad en líneas de aire', repuesto: 'Cartucho secador', costo: 110 },
    ],
    FRENOS_VALVULAS: [
      { km: 115000, t: 'C', desc: 'Fuga leve en manguera de cámara de freno', repuesto: 'Manguera y racor', costo: 85 },
    ],
    VALVULAS_AIRE: [
      { km: 26000, t: 'C', desc: 'Fuga de aire en válvula de freno', repuesto: 'Válvula relé', costo: 140 },
      { km: 28000, t: 'P', desc: 'Cambio preventivo de válvula y racores', repuesto: 'Válvula relé', costo: 110 },
      { km: 33000, t: 'C', desc: 'Pérdida de presión, el bus no arrancaba', repuesto: 'Válvula de descarga', costo: 160 },
    ],
    EMBRAGUE: [
      { km: 41000, t: 'C', desc: 'Embrague patinaba en subidas', repuesto: 'Disco, prensa y rodillo', costo: 520 },
      { km: 47000, t: 'P', desc: 'Cambio de embrague en mantenimiento mayor', repuesto: 'Kit de embrague', costo: 440 },
    ],
    NEUMATICOS_DEL: [
      { km: 35000, t: 'C', desc: 'Llanta reventada en ruta', repuesto: 'Dos llantas delanteras', costo: 742 },
      { km: 38000, t: 'P', desc: 'Cambio de llantas por labrado bajo', repuesto: 'Dos llantas delanteras', costo: 700 },
      { km: 39000, t: 'P', desc: 'Cambio de llantas por labrado bajo', repuesto: 'Dos llantas delanteras', costo: 700 },
    ],
  };

  const inicio = new Date('2023-01-10T13:00:00Z').getTime();
  const fechaDeKm = (km: number) => new Date(inicio + (km / 140) * 86_400_000); // ~140 km por día
  for (const [clave, lista] of Object.entries(vidas)) {
    const pieza = piezas.get(clave);
    if (!pieza) continue;
    let km = 0;
    for (const v of lista) {
      km += v.km;
      await prisma.mantenimiento.create({
        data: {
          busId: viejo.id,
          piezaId: pieza.id,
          tipo: v.t === 'C' ? 'CORRECTIVO' : 'PREVENTIVO',
          descripcion: v.desc,
          repuesto: v.repuesto,
          costo: v.costo,
          kmBus: km,
          kmPieza: v.km,
          fecha: fechaDeKm(km),
          registradoPorId: admin.id,
        },
      });
    }
  }

  // Arreglos menores de los buses activos (no cambian piezas del modelo)
  const menores = [
    { bus: 'BUS-01', km: 5200, dias: 70, tipo: 'PREVENTIVO' as const, desc: 'Cambio de aceite de motor y filtro', repuesto: 'Aceite 15W40 y filtro', costo: 65 },
    { bus: 'BUS-01', km: 11800, dias: 25, tipo: 'CORRECTIVO' as const, desc: 'Cambio de faro posterior izquierdo', repuesto: 'Faro posterior', costo: 70 },
    { bus: 'BUS-02', km: 4100, dias: 30, tipo: 'PREVENTIVO' as const, desc: 'Cambio de filtros de aire', repuesto: 'Filtro de aire grande y pequeño', costo: 60 },
    { bus: 'BUS-03', km: 7300, dias: 40, tipo: 'CORRECTIVO' as const, desc: 'Bisagra de puerta delantera', repuesto: 'Bisagra', costo: 38 },
    { bus: 'BUS-04', km: 2500, dias: 12, tipo: 'PREVENTIVO' as const, desc: 'Engrase general y ajuste de pernos', repuesto: null, costo: 20 },
  ];
  for (const m of menores) {
    const bus = await prisma.bus.findUnique({ where: { empresaId_codigo: { empresaId, codigo: m.bus } } });
    if (!bus) continue;
    await prisma.mantenimiento.create({
      data: {
        busId: bus.id,
        tipo: m.tipo,
        descripcion: m.desc,
        repuesto: m.repuesto,
        costo: m.costo,
        kmBus: m.km,
        fecha: new Date(Date.now() - m.dias * 86_400_000),
        registradoPorId: admin.id,
      },
    });
  }
}

/** Talleres y proveedores inventados para los mantenimientos de ejemplo que aún no los tienen. */
async function sembrarTalleres(empresaId: number) {
  const ejemplos = await prisma.mantenimiento.findMany({
    where: { bus: { empresaId, codigo: 'BUS-00', activo: false }, taller: null, proveedor: null },
    include: { pieza: { include: { sistemaPadre: true } } },
    orderBy: { kmBus: 'asc' },
  });
  const talleres: Record<string, string> = {
    FRENOS: 'Taller de frenos (ejemplo)',
    VALVULAS_AIRE: 'Taller de frenos (ejemplo)',
    EMBRAGUE: 'Mecánica general (ejemplo)',
    NEUMATICOS_DEL: 'Vulcanizadora (ejemplo)',
  };
  for (const [i, m] of ejemplos.entries()) {
    const sistema = m.pieza?.sistemaPadre?.clave ?? m.pieza?.clave ?? '';
    await prisma.mantenimiento.update({
      where: { id: m.id },
      data: {
        taller: talleres[sistema] ?? 'Mecánica general (ejemplo)',
        proveedor: i % 3 === 0 ? 'Almacén de repuestos B (ejemplo)' : 'Almacén de repuestos A (ejemplo)',
      },
    });
  }
}

main()
  .catch((e) => {
    console.error(e);
    throw e;
  })
  .finally(() => prisma.$disconnect());
