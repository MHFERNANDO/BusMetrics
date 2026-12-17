/**
 * Datos de prueba: una cooperativa, un administrador, dos choferes,
 * las 4 piezas del informe y BUS-01 a BUS-04.
 * Ejecutar con: npx prisma db seed
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PIEZAS = [
  // Parámetros del informe y del prototipo. Recalibrar con datos reales de las flotas.
  { clave: 'FRENOS', nombre: 'Frenos y zapatas', beta: 2.4, eta: 16000, sintoma: 'VIBRACION_FRENOS', pSintomaFalla: 0.85, pSintomaSinFalla: 0.29 },
  { clave: 'VALVULAS_AIRE', nombre: 'Válvulas de aire', beta: 2.0, eta: 30000, sintoma: 'FUGA_AIRE', pSintomaFalla: 0.85, pSintomaSinFalla: 0.29 },
  { clave: 'EMBRAGUE', nombre: 'Embrague', beta: 2.2, eta: 45000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null },
  { clave: 'NEUMATICOS_DEL', nombre: 'Neumáticos delanteros', beta: 2.6, eta: 40000, sintoma: null, pSintomaFalla: null, pSintomaSinFalla: null },
] as const;

const BUSES = [
  { codigo: 'BUS-01', linea: 'Línea 100 Ricaurte – Baños', km: 14500 },
  { codigo: 'BUS-02', linea: 'Línea 27 Sinincay', km: 6200 },
  { codigo: 'BUS-03', linea: 'Línea 100 Ricaurte – Baños', km: 9800 },
  { codigo: 'BUS-04', linea: 'Línea 27 Sinincay', km: 3100 },
];

async function main() {
  for (const p of PIEZAS) {
    await prisma.pieza.upsert({ where: { clave: p.clave }, update: { ...p }, create: { ...p } });
  }
  const piezas = await prisma.pieza.findMany();

  let empresa = await prisma.empresa.findFirst({ where: { nombre: 'Cooperativa Demo' } });
  if (!empresa) empresa = await prisma.empresa.create({ data: { nombre: 'Cooperativa Demo' } });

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
  console.log('Listo. Usuarios: admin@busmetrics.ec / luis@busmetrics.ec / maria@busmetrics.ec, clave: busmetrics123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
