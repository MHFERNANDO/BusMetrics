import { Rol } from '../modelos';

/**
 * Guías que se muestran sobre las pantallas reales. Cada paso señala un elemento con un selector CSS.
 * Si cambian una clase o un id que aparece aquí, actualícenlo también: un paso cuyo elemento no se encuentra se omite.
 */
export interface PasoGuia {
  /** Nombre para empezar desde aquí (lo usan los temas de la ayuda). */
  id?: string;
  sel: string;
  titulo: string;
  texto: string;
  /** La persona toca el elemento real para continuar. Solo en cosas que no guardan ni borran nada. */
  tocar?: boolean;
}

export interface Guia {
  id: string;
  rol: Rol;
  /** Pantallas donde aparece. */
  patron: RegExp;
  /** A dónde ir para verla desde la ayuda. ':bus' se cambia por el bus más urgente. */
  ruta: string;
  pasos: PasoGuia[];
}

export const GUIAS: Guia[] = [
  // ==================== Propietario ====================
  {
    id: 'flota', rol: 'ADMIN', patron: /^\/panel\/flota$/, ruta: '/panel/flota',
    pasos: [
      { sel: 'bm-flota .cifras', titulo: 'Su flota de un vistazo', texto: 'Cuántos buses tiene, cuántos deben ir al taller y a cuántos les toca revisión pronto.' },
      { id: 'cuando', sel: 'bm-flota .lista li:first-child .fila', titulo: 'Cuándo mandar un bus al taller', texto: '🟢 Menos de 40 %: sigue trabajando.\n🟡 De 40 a 69 %: aparte un día para revisarlo.\n🔴 70 % o más: revíselo antes del próximo turno.' },
      { sel: 'bm-flota .lista', titulo: 'El más urgente va primero', texto: 'Toque cualquier bus para ver qué pieza revisar y registrar sus arreglos.' },
      { sel: 'bm-flota .cabecera .btn', titulo: 'Agregar un bus', texto: 'Desde aquí registra cada unidad nueva.' },
      { sel: 'bm-layout .barra-movil bm-campana a, bm-layout .lateral .con-numero', titulo: 'Sus avisos', texto: 'Aquí quedan las fallas que reportan los conductores y los buses que necesitan taller.' },
    ],
  },
  {
    id: 'bus-nuevo', rol: 'ADMIN', patron: /^\/panel\/buses\/nuevo$/, ruta: '/panel/buses/nuevo',
    pasos: [
      { sel: '#codigo', titulo: '1. Póngale un nombre', texto: 'Use el número de disco, que es como todos lo conocen. La placa y la línea son opcionales.' },
      { sel: '#km', titulo: '2. Copie el tablero', texto: 'Escriba los kilómetros que marca el bus hoy. Con ese número se comparan los turnos.' },
      { sel: 'bm-bus-nuevo .grid2:nth-of-type(2), bm-bus-nuevo form .grid2:last-of-type', titulo: '3. ¿Hace cuánto cambió cada cosa?', texto: 'Ponga los kilómetros que lleva desde el último cambio. Si deja 0, BusMetrics cree que la pieza está nueva. Si no recuerda, un aproximado es mejor que 0.' },
      { sel: 'bm-bus-nuevo summary', titulo: '¿Cambió solo una parte?', texto: 'Aquí puede poner cada parte por separado, por ejemplo solo las zapatas.' },
      { sel: 'bm-bus-nuevo button[type=submit]', titulo: '4. Guarde', texto: 'El bus aparece en su flota con su riesgo calculado. Cada bus activo ocupa un cupo de su plan.' },
    ],
  },
  {
    id: 'bus', rol: 'ADMIN', patron: /^\/panel\/buses\/\d+$/, ruta: '/panel/buses/:bus',
    pasos: [
      { id: 'km', sel: 'bm-bus-detalle .cabecera .link', titulo: 'Si los km no coinciden', texto: 'Toque aquí y copie lo que marca el tablero. Las piezas no pierden los km que llevan de uso.' },
      { id: 'riesgo', sel: 'bm-bus-detalle .pieza', titulo: 'Qué tan urgente es', texto: 'El porcentaje es el riesgo de falla hoy, y debajo dice en cuántos kilómetros o días revisarlo.' },
      { sel: 'bm-bus-detalle .subpiezas-toggle', titulo: 'Tóquelo: vea qué parte es', texto: 'Se abren las partes para que el mecánico vaya directo a la que está gastada.', tocar: true },
      { id: 'registrar', sel: '#m-pieza', titulo: '¿Cambió una pieza? Elíjala aquí', texto: 'Escoja la parte exacta: su contador vuelve a cero y el riesgo baja. Si fue otra cosa, como aceite o luces, deje "No, fue otro arreglo".' },
      { sel: '#m-tipo', titulo: '¿Ya se había dañado?', texto: 'Correctivo: se cambió porque falló. Preventivo: se cambió antes. Es importante, porque así aprende cuánto duran sus piezas.' },
      { sel: 'bm-bus-detalle .par', titulo: 'Quién lo hizo y dónde compró', texto: 'Con esto después compara qué taller cobra más y qué repuesto dura menos.' },
      { sel: 'bm-bus-detalle form.tarjeta button[type=submit]', titulo: 'Guarde el arreglo', texto: 'El riesgo se actualiza enseguida y el gasto se suma a su resumen del mes.' },
      { id: 'reportes', sel: 'bm-bus-detalle .dos > section:nth-child(2)', titulo: 'Lo que reportó el conductor', texto: 'Si lo revisó y no era nada, toque "Marcar revisado" y el riesgo baja. Si cambió la pieza, se marca solo.' },
    ],
  },
  {
    id: 'turnos', rol: 'ADMIN', patron: /^\/panel\/turnos$/, ruta: '/panel/turnos',
    pasos: [
      { sel: 'bm-turnos #bus', titulo: '1. Elija el bus', texto: 'Los turnos se cargan bus por bus.' },
      { sel: 'bm-turnos #planta', titulo: '2. ¿Quién lo maneja siempre?', texto: 'Ese es el chofer de planta. Maneja todos los días en que no ponga a otro.' },
      { sel: 'bm-turnos .subir', titulo: '3. Suba la foto de la hoja', texto: 'Tome una foto derecha y con buena luz. La app lee las horas y usted las revisa antes de guardar.' },
      { sel: 'bm-turnos .dias li:first-child', titulo: 'O llene un día a mano', texto: 'En cada día puede ver las horas, corregirlas o cambiar de conductor. Sin turno cargado, el conductor no puede empezar.' },
    ],
  },
  {
    id: 'taller', rol: 'ADMIN', patron: /^\/panel\/mantenimientos$/, ruta: '/panel/mantenimientos',
    pasos: [
      { sel: 'bm-mantenimientos .kpis', titulo: 'Cuánto ha gastado', texto: 'Fíjese en el porcentaje correctivo: mientras más bajo, menos se le están dañando los buses en la calle.' },
      { id: 'mes', sel: 'bm-mantenimientos .mes button', titulo: 'Toque un mes', texto: 'Verá qué se hizo, en qué bus, quién lo hizo y cuánto costó.', tocar: true },
      { id: 'comparar', sel: 'bm-mantenimientos .grupos', titulo: 'Compare antes de pagar', texto: 'Qué repuesto dura menos, qué taller cobra más y dónde compra usted. Sale de lo que anota en cada arreglo.' },
      { sel: 'bm-mantenimientos .ver-filtros, bm-mantenimientos .filtros', titulo: 'Busque lo que necesita', texto: 'Filtre por bus, por pieza o por fechas.' },
      { id: 'ficha', sel: 'bm-mantenimientos .cabecera .acciones', titulo: 'Llévelo impreso', texto: '"Generar ficha" arma una hoja para imprimir o guardar en PDF. El CSV se abre en Excel.' },
    ],
  },
  {
    id: 'duracion', rol: 'ADMIN', patron: /^\/panel\/duracion$/, ruta: '/panel/duracion',
    pasos: [
      { sel: 'bm-duracion .alerta', titulo: 'Algo se gasta muy rápido', texto: 'Cuando vea este aviso, pregunte por la marca del repuesto o pruebe otro taller.' },
      { sel: 'bm-duracion li', titulo: 'Cada cuánto revisar', texto: 'La barra es lo que dura en sus buses y la raya es lo normal. Si la barra no llega a la raya, se está gastando antes.' },
    ],
  },
  {
    id: 'reportes', rol: 'ADMIN', patron: /^\/panel\/reportes$/, ruta: '/panel/reportes',
    pasos: [
      { sel: 'bm-reportes .tabs', titulo: 'Lo que dicen sus conductores', texto: '"Por revisar" es lo pendiente. En "Todos" queda el historial.' },
      { sel: 'bm-reportes .items li', titulo: 'Revíselo y márquelo', texto: 'Toque el código del bus para ver la pieza. Si no era nada, use "Marcar revisado".' },
    ],
  },
  {
    id: 'choferes', rol: 'ADMIN', patron: /^\/panel\/choferes$/, ruta: '/panel/choferes',
    pasos: [
      { sel: 'bm-choferes form', titulo: 'Agregar un conductor', texto: 'Escriba su nombre, un correo y una clave. Con ese correo y esa clave entra él a la app: entrégueselos usted.' },
      { sel: 'bm-choferes .items', titulo: '¿Ya no trabaja con usted?', texto: '"Quitar acceso" no le deja volver a entrar, y su historial se conserva.' },
    ],
  },
  {
    id: 'plan', rol: 'ADMIN', patron: /^\/panel\/plan$/, ruta: '/panel/plan',
    pasos: [
      { sel: 'bm-plan section:first-child', titulo: 'Cuántos buses cubre', texto: 'Para agregar otro bus necesita un cupo libre.' },
      { sel: 'bm-plan section:nth-child(2)', titulo: 'Cambie el número aquí', texto: 'Mientras más buses, menos paga por cada uno. El precio se actualiza antes de guardar.' },
    ],
  },

  // ==================== Conductor ====================
  {
    id: 'mis-turnos', rol: 'CHOFER', patron: /^\/bus$/, ruta: '/bus',
    pasos: [
      { sel: 'bm-mis-turnos .hoy-card, bm-mis-turnos .vacio', titulo: 'Tu turno de hoy', texto: 'Aquí ves tu bus, tu ruta y tus horas. Si no sale nada, pídele al propietario que cargue la hoja.' },
      { sel: 'bm-mis-turnos .ver-horario', titulo: 'Toca para ver las horas', texto: 'Salen todas las vueltas con sus horas de paso.', tocar: true },
      { sel: 'bm-mis-turnos .btn-empezar', titulo: 'Cuando estés en el bus', texto: 'Toca este botón antes de salir. Si te pide la ubicación, elige "Precisa" y "Mientras se usa la app".' },
      { sel: 'bm-elegir-bus bm-campana a', titulo: 'Tus avisos', texto: 'Cada noche te llega aquí qué bus manejas mañana.' },
    ],
  },
  {
    id: 'turno', rol: 'CHOFER', patron: /^\/turno$/, ruta: '/turno',
    pasos: [
      { sel: 'bm-turno .odo-card', titulo: 'Los km se cuentan solos', texto: 'Debe decir "GPS activo". Deja la app abierta y la pantalla encendida durante todo el turno.' },
      { sel: 'bm-turno .btn-salida', titulo: 'Marca cada salida', texto: 'Tócalo justo cuando arrancas la vuelta. Así queda guardada tu hora.' },
      { id: 'reportar', sel: 'bm-turno .grid-botones', titulo: '¿Sientes algo raro?', texto: 'Toca lo que notas y el dueño se entera al instante. Hazlo solo con el bus detenido.' },
      { id: 'terminar', sel: 'bm-turno .btn-terminar', titulo: 'Al final del día', texto: 'Termina el turno y escribe los km que marca el tablero.' },
    ],
  },
];

/** Temas de la ayuda, por lo que la persona quiere hacer. */
export interface Tema {
  titulo: string;
  resumen: string;
  guia: string;
  desde?: string;
}

export const TEMAS: Record<Rol, { grupo: string; temas: Tema[] }[]> = {
  ADMIN: [
    {
      grupo: 'Para empezar',
      temas: [
        { titulo: 'Agregar un bus', resumen: 'Qué datos poner y qué hacer si no los recuerda', guia: 'bus-nuevo' },
        { titulo: 'Agregar un conductor', resumen: 'Crearle su correo y su clave', guia: 'choferes' },
        { titulo: 'Cargar los turnos', resumen: 'Con una foto de la hoja o a mano', guia: 'turnos' },
      ],
    },
    {
      grupo: 'Día a día',
      temas: [
        { titulo: 'Cuándo mandar un bus al taller', resumen: 'Qué significan el verde, el amarillo y el rojo', guia: 'flota', desde: 'cuando' },
        { titulo: 'Saber qué pieza revisar', resumen: 'Abrir un bus y ver sus partes', guia: 'bus', desde: 'riesgo' },
        { titulo: 'Registrar un cambio o un arreglo', resumen: 'Para que el riesgo baje y el gasto quede anotado', guia: 'bus', desde: 'registrar' },
        { titulo: 'Atender un reporte del conductor', resumen: 'Revisarlo y marcarlo', guia: 'reportes' },
        { titulo: 'Corregir el kilometraje', resumen: 'Si no coincide con el tablero', guia: 'bus', desde: 'km' },
      ],
    },
    {
      grupo: 'Cuentas y gastos',
      temas: [
        { titulo: 'Ver los gastos del mes', resumen: 'Qué se hizo y cuánto costó', guia: 'taller', desde: 'mes' },
        { titulo: 'Comparar talleres y repuestos', resumen: 'Quién cobra más y qué dura menos', guia: 'taller', desde: 'comparar' },
        { titulo: 'Imprimir la ficha', resumen: 'Para el taller o para sus cuentas', guia: 'taller', desde: 'ficha' },
        { titulo: 'Saber cuánto duran sus piezas', resumen: 'Y si se gastan antes de lo normal', guia: 'duracion' },
        { titulo: 'Cambiar su plan', resumen: 'Cubrir más o menos buses', guia: 'plan' },
      ],
    },
  ],
  CHOFER: [
    {
      grupo: 'Tu turno',
      temas: [
        { titulo: 'Ver y empezar mi turno', resumen: 'Tus horas y el botón para salir', guia: 'mis-turnos' },
        { titulo: 'Marcar salidas y contar km', resumen: 'Lo que haces mientras manejas', guia: 'turno' },
        { titulo: 'Reportar una falla', resumen: 'Avisarle al dueño con un toque', guia: 'turno', desde: 'reportar' },
        { titulo: 'Terminar el turno', resumen: 'Y escribir los km del tablero', guia: 'turno', desde: 'terminar' },
      ],
    },
  ],
};
