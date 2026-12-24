import { Limitador } from '../common/limitador';
import { agruparPorNombre } from './mantenimientos.service';

it('agrupa talleres aunque estén escritos con otras tildes o mayúsculas', () => {
  const fila = (taller: string | null, costo: number, tipo: 'CORRECTIVO' | 'PREVENTIVO' = 'PREVENTIVO', kmPieza: number | null = null) => ({ taller, costo, tipo, kmPieza });
  const r = agruparPorNombre(
    [fila('Taller Pérez', 100, 'CORRECTIVO', 10000), fila(' taller  perez ', 50.5, 'PREVENTIVO', 20000), fila('Otro', 20), fila(null, 999)],
    (f) => f.taller,
  );
  expect(r).toEqual([
    { nombre: 'Taller Pérez', cantidad: 2, correctivos: 1, gasto: 150.5, costoPromedio: 75.25, vidaPromedio: 15000 },
    { nombre: 'Otro', cantidad: 1, correctivos: 0, gasto: 20, costoPromedio: 20, vidaPromedio: null },
  ]);
});

it('el limitador corta al llegar al máximo y se puede olvidar', () => {
  const l = new Limitador(2, 60_000, 'Espere');
  l.anotar('a');
  l.revisar('a');
  l.anotar('a');
  expect(() => l.revisar('a')).toThrow('Espere');
  l.revisar('b');
  l.olvidar('a');
  l.revisar('a');
});
