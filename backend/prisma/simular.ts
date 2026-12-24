/**
 * Agrega mantenimientos SIMULADOS para probar y analizar el modelo predictivo.
 *
 *   npm run simular              → un bus simulado dado de baja con 150.000 km de historia
 *   npm run simular -- 300000    → con más km de historia (más datos)
 *
 * Cada vez que se corre agrega otro bus simulado (SIM-01, SIM-02, …), así el modelo
 * tiene cada vez más datos. También agrega arreglos menores a los buses activos.
 * Todo queda marcado con "[Simulado]" en la descripción.
 */
import { PrismaClient } from '@prisma/client';
import { aleatorio, MENORES, simularBus } from '../src/simulacion/simulacion';

const prisma = new PrismaClient();
const KM_POR_DIA = 160;

async function main() {
  const kmTotales = Number(process.argv[2]) || 150000;
  const admin =
    (await prisma.usuario.findUnique({ where: { email: 'admin@busmetrics.ec' } })) ??
    (await prisma.usuario.findFirst({ where: { rol: 'ADMIN' } }));
  if (!admin) throw new Error('No hay ningún administrador. Corra primero: npx prisma db seed');
  const empresaId = admin.empresaId;

  // Solo los sistemas: cada cambio de sistema enseña a su parte principal (zapatas, válvula relé, disco, llantas)
  const piezas = await prisma.pieza.findMany({ where: { sistemaPadreId: null } });
  const previos = await prisma.bus.count({ where: { empresaId, codigo: { startsWith: 'SIM-' } } });
  const codigo = `SIM-${String(previos + 1).padStart(2, '0')}`;
  const azar = aleatorio(Date.now() % 2 ** 31);

  // 1. Un bus simulado, ya dado de baja, con toda su historia de cambios de piezas
  const cambios = simularBus(piezas, kmTotales, azar);
  const bus = await prisma.bus.create({
    data: { codigo, linea: 'Unidad simulada (dada de baja)', kmTotal: kmTotales, activo: false, empresaId },
  });
  const inicio = Date.now() - (kmTotales / KM_POR_DIA) * 86_400_000;
  const porClave = new Map(piezas.map((p) => [p.clave, p.id]));
  await prisma.mantenimiento.createMany({
    data: cambios.map((c) => ({
      busId: bus.id, piezaId: porClave.get(c.clave), tipo: c.tipo, descripcion: c.descripcion,
      repuesto: c.repuesto, costo: c.costo, kmBus: c.kmBus, kmPieza: c.kmPieza,
      fecha: new Date(inicio + (c.kmBus / KM_POR_DIA) * 86_400_000), registradoPorId: admin.id,
    })),
  });

  // 2. Arreglos menores en los buses activos (no reinician piezas, solo suman gasto)
  const activos = await prisma.bus.findMany({ where: { empresaId, activo: true } });
  let menores = 0;
  for (const b of activos) {
    for (let i = 0; i < 3; i++) {
      const m = MENORES[Math.floor(azar() * MENORES.length)];
      const dias = Math.round(azar() * 180);
      await prisma.mantenimiento.create({
        data: {
          busId: b.id, tipo: m.tipo, descripcion: `[Simulado] ${m.descripcion}`, repuesto: m.repuesto,
          costo: Math.round((m.costo[0] + azar() * (m.costo[1] - m.costo[0])) * 100) / 100,
          kmBus: Math.max(0, Math.round(b.kmTotal - dias * (KM_POR_DIA / 2))),
          fecha: new Date(Date.now() - dias * 86_400_000), registradoPorId: admin.id,
        },
      });
      menores++;
    }
  }

  const fallas = cambios.filter((c) => c.tipo === 'CORRECTIVO').length;
  console.log(`Listo: ${codigo} con ${cambios.length} cambios de piezas (${fallas} por falla) y ${menores} arreglos menores en ${activos.length} buses activos.`);
  console.log('Abra "Duración de piezas" (o la vista técnica) en el panel para ver el cambio.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
