# BusMetrics: MVP

Mantenimiento predictivo para buses urbanos. El chofer usa una app en su celular que cuenta los kilómetros por GPS y le deja reportar fallas con un toque. El propietario ve en un panel qué bus mandar al taller. Es **una sola app**: al iniciar sesión, cada usuario entra a la interfaz que le corresponde (propietario → panel, chofer → su turno).

## Estructura

```
BusMetrics/
├── backend/   API en NestJS + PostgreSQL (Prisma). Login, roles y motor de riesgo.
├── app/       La app única (Angular + Ionic + Capacitor). Corre en el navegador y como APK de Android.
│   └── src/app/
│       ├── cuenta/      Login único, registro de propietarios y vista de pago
│       ├── compartido/  Sesión, guardias por rol, resumen del plan
│       ├── panel/       Interfaz del propietario (rol ADMIN), rutas /panel/*
│       └── chofer/      Interfaz del chofer (rol CHOFER), rutas /bus y /turno
└── docker-compose.yml   Base de datos PostgreSQL para desarrollo.
```

Todo es TypeScript, así que cualquiera del equipo puede moverse entre las tres partes.

```
 App BusMetrics ──► login ──┬─ ADMIN  → /panel  (flota, turnos, choferes, mi plan)
 (Ionic + Angular)          └─ CHOFER → /bus    (turno de hoy, GPS, reportes)
        │
        └──►  API NestJS  ──►  PostgreSQL (Prisma)
              /api/auth/*  /api/admin/*  /api/chofer/*  /api/plan/*
```

## Requisitos

- Node.js 20 o 22
- Podman o Docker para la base de datos. En Fedora usen Podman: `sudo dnf install podman-compose` y cambien `docker compose` por `podman compose`. Si no quieren contenedores, sirve un PostgreSQL instalado a mano.
- Para el APK: Android Studio

## Arrancar en desarrollo

Abran dos terminales.

**1. Base de datos y backend**

```bash
podman compose up -d            # levanta PostgreSQL (o docker compose up -d)
cd backend
cp .env.example .env            # y cambien JWT_SECRET
npm install
npx prisma migrate dev --name inicial   # crea las tablas
npx prisma db seed              # carga datos de prueba
npm run start:dev               # API en http://localhost:3000/api
```

Después de traer cambios de GitHub, `bash actualizar.sh` hace todo: respaldo de la base, migraciones, cliente de Prisma, datos de ejemplo y arranque del backend.

**2. La app (propietario y chofer)**

```bash
cd app
npm install
npm start                       # http://localhost:8100
```

Entren con un usuario de prueba: según el rol, la app abre el panel o la pantalla del chofer. Para probar los dos a la vez, usen una ventana normal y otra de incógnito.

### Usuarios de prueba (los crea el seed)

| Rol    | Correo                | Clave         |
|--------|-----------------------|---------------|
| Admin  | admin@busmetrics.ec   | busmetrics123 |
| Chofer | luis@busmetrics.ec    | busmetrics123 |
| Chofer | maria@busmetrics.ec   | busmetrics123 |

### Probar el caso del informe

1. Entren como admin: BUS-01 aparece en **Preventivo** (frenos al 49 %; con el catálogo puro serían 56 %, pero el modelo ya aprendió del historial de ejemplo que en esta flota los frenos duran un poco más).
2. Entren a la app como Luis, elijan BUS-01 y toquen **Vibra al frenar**.
3. Recarguen el panel: BUS-01 pasa a **Mandar al taller** (frenos al 74 %).
4. En el detalle del bus registren un mantenimiento de "Frenos y zapatas: sistema completo": el contador de todas sus partes vuelve a cero, el riesgo baja a 0 % y el reporte queda como revisado.

En la app del chofer, en modo desarrollo, hay un botón **Simular 250 m** para sumar kilómetros sin moverse.

## Cuentas y plan por bus

- **Registro:** desde el login, *Crear cuenta de propietario* (`/registro`). Pide nombre, nombre de la flota, correo, clave y cuántos buses va a registrar. El segundo paso es la **vista de pago**: muestra el precio y las formas de pago como *Próximamente*. Todavía no se cobra; la cuenta se crea con el plan en estado *pago pendiente*.
- **Precio:** por bus. oferta de lanzamiento de $15 por bus el primer mes. Desde el segundo, por bus al mes: $25 con 1 bus, $22 de 2 a 4 y $20 desde 5 (`backend/src/plan/precios.ts`).
- **Límite:** cada bus activo ocupa un cupo. Si el plan cubre 1 bus, no deja agregar un segundo hasta ampliar el plan en **Mi plan**. No deja bajar el plan por debajo de los buses activos.
- **Falta:** conectar una pasarela de pago (Payphone, Kushki o similar) y marcar el plan como *ACTIVO* cuando se confirme el pago.

## Turnos de la cooperativa

La cooperativa entrega al propietario hojas impresas con el turno de cada bus por día: ruta, vueltas y horas de paso, o "Descansa". En BusMetrics:

1. **Propietario (panel → Turnos de la cooperativa):** elige el bus, define su **chofer de planta** y toca **Subir foto de las hojas**. La foto se lee automáticamente, el propietario corrige lo que haga falta y guarda. También puede **llenar un día a mano** o cambiar el chofer de un día puntual (para choferes que manejan por días).
2. **Chofer (app):** al entrar ve **su turno de hoy** con las horas de cada vuelta y la próxima salida resaltada, el botón para empezar el turno en ese bus y los **próximos días**.

Quién ve cada día: el chofer asignado a ese día; si no hay uno, el chofer de planta del bus.

La lectura de la foto usa **Google Gemini** (tiene nivel gratuito). Saquen una clave en https://aistudio.google.com/apikey y pónganla en `backend/.env` como `GEMINI_API_KEY` (ver `.env.example`). Sin clave todo lo demás funciona y los turnos se llenan a mano. Si algún día prefieren Anthropic: `LECTOR_IA=anthropic` y `ANTHROPIC_API_KEY`.

El seed crea turnos de ejemplo de esta semana para el BUS-01 (chofer de planta: Luis; el viernes lo maneja María).

## Turnos del chofer y puntualidad

- El chofer **solo puede empezar un turno si la cooperativa le asignó uno hoy** en ese bus (como chofer de planta o asignado ese día). Si no hay hoja cargada, la app se lo explica.
- Al entrar ve su turno de hoy (primera salida, vueltas, última llegada) y un solo botón: **Empezar turno**.
- Durante el turno, el botón **"Salí en la vuelta N"** guarda la hora real de salida y los minutos de diferencia con la hoja. El propietario lo ve en la ficha del bus (*Últimos turnos*).

## Fichas y subtotales

- **Generar ficha** (en la ficha del bus y en *Historial de taller*) abre una hoja lista para imprimir o guardar en PDF: datos del bus, estado de las piezas, subtotales preventivo/correctivo, subtotales por pieza y el detalle con total. Respeta los filtros del historial.
- Las tablas del historial muestran subtotal preventivo, subtotal correctivo y total.

## Resumen mensual, talleres y proveedores

- Al registrar un mantenimiento se puede anotar el **taller o mecánico** y **dónde se compró el repuesto**. El formulario sugiere los nombres ya usados.
- *Historial de taller* muestra un **resumen por mes** (cuántos trabajos, preventivo, correctivo y total; al tocar un mes se ve qué se hizo) y el gasto **por repuesto, por taller y por proveedor**. Los nombres se agrupan aunque cambien tildes o mayúsculas.
- Los talleres y proveedores del BUS-00 son inventados y dicen "(ejemplo)".

## Corregir el kilometraje

En la ficha del bus, **Corregir km** ajusta la lectura al tablero. No cuenta como recorrido: cada pieza conserva los km que lleva de uso.

## Datos simulados para analizar el modelo

```bash
cd backend
npm run simular              # agrega un bus simulado dado de baja con 150.000 km de historia
npm run simular -- 300000    # más historia = más datos
```

Cada corrida agrega otro bus (`SIM-01`, `SIM-02`…) con los cambios de cada pieza sorteados de una Weibull "real" distinta del catálogo (frenos η = 14.500 km, válvulas 31.000, embrague 41.000, neumáticos 43.000) y con la política de cambiar la pieza al 70 % del catálogo. Así se puede ver en la *Vista técnica* cómo η se acerca al valor real a medida que hay más datos. También agrega arreglos menores a los buses activos. Todo queda marcado con **[Simulado]**.

## Probar la app en un celular real

1. Instalen Android Studio y activen la *Depuración por USB* en el celular.
2. Celular y computadora en la misma red wifi, y el backend prendido.
3. `bash celular.sh`: detecta la IP de la computadora, compila la app, la pasa al proyecto de Android y abre Android Studio.
4. En Android Studio elijan el celular y denle a **Run**.

Para probar rápido sin APK: `npm run start:red` dentro de `app` y abran `http://SU_IP:8100` en el celular (cambien `apiUrl` en `environment.ts` y agreguen esa dirección a `CORS_ORIGINS`). Ahí el GPS no funciona, porque el navegador lo exige con https.

`npm run android` hace lo mismo pero apunta al servidor publicado (`environment.prod.ts`), que todavía no existe.

## Tutorial interactivo

La primera vez que alguien entra en un celular sale un tutorial de práctica, distinto para el propietario y el conductor (`app/src/app/compartido/tutorial`). No toca datos reales.

Luego, la primera vez que entra en cada pantalla, una guía señala los botones de verdad y explica cómo se hace cada cosa (`app/src/app/compartido/guia`). Los textos están en `guias.ts`. Cada paso apunta a un elemento con un selector CSS: si cambian esa clase o ese id, cámbienlo también ahí, porque un paso cuyo elemento no aparece se omite sin avisar.

Todo queda en *Más → Tutorial* (propietario) y al final de la pantalla de turnos (conductor), ordenado por lo que la persona quiere hacer. Para verlo como si fuera la primera vez, borren `bm-tutorial-…` y `bm-guias-…` del almacenamiento del navegador o reinstalen la app.

## Notificaciones

- **Propietario:** un conductor reportó una falla (una vez por hora por el mismo síntoma), un bus empeoró a preventivo o a taller, o faltan turnos para mañana. **Conductor:** le asignaron un turno, y cada noche su turno del día siguiente.
- Los avisos quedan en la **campanita** y, con Firebase configurado, llegan al celular con la app cerrada. El servidor revisa los buses cada 10 minutos y manda los recordatorios entre las 19:00 y las 22:00.
- **Configurar Firebase** (una vez): crear un proyecto en https://console.firebase.google.com, agregar una app de Android con el paquete `ec.busmetrics.chofer` y descargar:
  1. `google-services.json` → `app/android/app/google-services.json`
  2. Configuración del proyecto → Cuentas de servicio → *Generar nueva clave privada* → guardarla como `backend/firebase-clave.json`. **Es secreta: git la ignora, no la compartan.**
- Después: reiniciar el backend, `bash celular.sh` y **Run**. En la app, *Avisos → Enviar una de prueba*.

## El método no se muestra a los clientes

- El panel solo enseña resultados: riesgo, cuándo revisar y cuánto duran las piezas. La API tampoco envía parámetros ni fórmulas.
- **Vista técnica (equipo):** `/panel/tecnico` (no sale en el menú, hay que escribir la dirección) tiene las fórmulas y las curvas para explicarlas en clase. Solo existe en desarrollo (`npm start`) y pide `VISTA_TECNICA="si"` en `backend/.env`. Al compilar para publicar o para el celular no se incluye.

## El motor de riesgo

Está en `backend/src/riesgo/riesgo.ts`, con pruebas en `riesgo.spec.ts` (`npm test` dentro de `backend`).

- **Weibull:** `F(t) = 1 − e^(−(t/η)^β)`, donde `t` son los km desde que se cambió la pieza.
- **Bayes:** si el chofer reportó el síntoma de esa pieza y todavía no se atendió, `P(F|S) = P(S|F)·P(F) / [P(S|F)·P(F) + P(S|¬F)·(1−P(F))]`.
- **Estados:** riesgo ≥ 70% → *Mandar al taller*; ≥ 40% → *Preventivo*; menos → *Óptimo*.
- **Km restantes:** los km que faltan para que la pieza llegue al 70%, y en cuántos días al ritmo del bus (km por día de los últimos 30 días, según los turnos; si lleva menos tiempo en la app, se divide para los días que lleva).
- **Aprendizaje (Bayes conjugado):** con β fijo, θ = η^β tiene prior Gamma inversa centrada en el η del catálogo con peso n₀ = 3. Cada cambio de pieza registrado aporta los km que duró: los correctivos cuentan como falla y los preventivos como dato censurado (aguantó al menos esos km). η = ((n₀·η₀^β + Σ tᵢ^β) / (n₀ + r))^(1/β). Sin historial queda exactamente el catálogo. Aprende de toda la flota de la empresa, incluidos buses dados de baja.
- **Sistemas y sub-piezas:** cada sistema se divide en partes y falla si falla una: `R = 1 − ∏(1 − Rᵢ)`. La parte principal (la de mayor `pesoCritico`) aprende de los cambios registrados al sistema completo. `pesoCritico = 0` es un ajuste periódico, como la alineación: se muestra, pero no suma.
- **Próximos 30 días:** P(falla antes de t+Δ | funciona en t) = 1 − e^((t/η)^β − ((t+Δ)/η)^β), con Δ = km por día × 30 (o 3.000 km si el bus no tiene turnos).
- **En el panel:** cada pieza muestra su riesgo, cuándo conviene revisarla y sus partes. *Historial de taller* tiene filtros, gasto por mes, resumen por pieza y por bus, y descarga en CSV. *Duración de piezas* compara cuánto dura cada una en la flota frente a lo normal.
- **Datos de ejemplo:** el seed crea un BUS-00 dado de baja con los cambios de piezas de toda su vida, para que el modelo tenga de dónde aprender.

Los parámetros de cada pieza (β, η, sensibilidad, falsa alarma) están en la tabla `Pieza` y se cargan en `prisma/seed.ts`. Los de los sistemas son los del informe y del prototipo; las zapatas usan el η del informe para frenos (16.000 km) y las demás partes son estimaciones. Hay que recalibrarlos con los datos que vayan juntando las flotas.

| Pieza | β | η (km) | Síntoma | P(S\|F) | P(S\|¬F) |
|---|---|---|---|---|---|
| Frenos y zapatas | 2.4 | 16,000 | Vibración en frenos | 0.85 | 0.29 |
| Válvulas de aire | 2.0 | 30,000 | Fuga o ruido de aire | 0.85* | 0.29* |
| Embrague | 2.2 | 45,000 | — | — | — |
| Neumáticos delanteros | 2.6 | 40,000 | — | — | — |

\* Para las válvulas copiamos los valores de frenos porque el informe no trae datos propios. Hay que calcularlos.

## API

Todas las rutas empiezan con `/api` y, salvo el login, piden el encabezado `Authorization: Bearer <token>`.

| Método | Ruta | Rol | Para qué |
|---|---|---|---|
| POST | `/auth/login` | — | Devuelve token y usuario |
| POST | `/auth/registro` | — | Crea la cuenta de un propietario (sin cobro por ahora) |
| GET | `/plan/precios` | — | Precio por bus |
| GET/PATCH | `/admin/plan` | ADMIN | Ver o cambiar cuántos buses cubre el plan |
| GET/PUT | `/admin/hojas` | ADMIN | Turnos de la cooperativa de un bus (ver / guardar) |
| POST | `/admin/hojas/leer-foto` | ADMIN | Leer la foto de las hojas impresas |
| PATCH | `/admin/hojas/:id/chofer` | ADMIN | Cambiar el chofer de un día |
| DELETE | `/admin/hojas/:id` | ADMIN | Borrar el turno de un día |
| PATCH | `/admin/buses/:id/chofer-planta` | ADMIN | Chofer de planta del bus |
| GET | `/chofer/mis-turnos` | CHOFER | Turnos del chofer desde hoy |
| GET | `/auth/yo` | todos | Usuario de la sesión |
| GET | `/admin/flota` | ADMIN | Resumen y salud de todos los buses |
| GET | `/admin/piezas` | ADMIN | Catálogo de piezas |
| GET | `/admin/buses/:id` | ADMIN | Detalle: piezas, reportes, mantenimientos, turnos |
| POST | `/admin/buses` | ADMIN | Crear bus |
| PATCH | `/admin/buses/:id` | ADMIN | Editar o desactivar bus, corregir su kilometraje |
| PATCH | `/admin/buses/:id/piezas/:piezaId` | ADMIN | Corregir km desde el último cambio |
| GET/POST | `/admin/choferes` | ADMIN | Listar y crear choferes |
| PATCH | `/admin/choferes/:id` | ADMIN | Quitar o devolver acceso, cambiar clave |
| GET | `/admin/reportes?pendientes=true` | ADMIN | Reportes de choferes |
| PATCH | `/admin/reportes/:id/atender` | ADMIN | Marcar reporte como revisado |
| POST | `/admin/mantenimientos` | ADMIN | Registrar mantenimiento (reinicia la pieza y guarda cuánto duró) |
| GET | `/admin/mantenimientos?busId&piezaId&tipo&desde&hasta` | ADMIN | Historial de taller de la flota con totales |
| GET | `/admin/mantenimientos/sugerencias` | ADMIN | Repuestos, talleres y proveedores ya usados |
| GET | `/admin/duracion` | ADMIN | Cuánto dura cada pieza en la flota frente a lo normal |
| GET | `/admin/modelo` | ADMIN | Vista técnica del equipo (requiere `VISTA_TECNICA="si"`) |
| GET | `/chofer/buses` | CHOFER | Buses para elegir |
| GET | `/chofer/turno` | CHOFER | Turno abierto, si hay |
| POST | `/chofer/turnos` | CHOFER | Empezar turno en un bus |
| POST | `/chofer/turnos/:id/km` | CHOFER | Sumar km (máx. 5 por envío) |
| POST | `/chofer/turnos/:id/fin` | CHOFER | Terminar turno |
| POST | `/chofer/reportes` | CHOFER | Reportar síntoma |

Cada consulta del admin se filtra por su `empresaId`, así que una cooperativa nunca ve los buses de otra.

## Cómo repartirnos el trabajo (propuesta para 4)

| Persona | Parte | Primeras tareas |
|---|---|---|
| 1 | Backend y base de datos | Levantar todo, revisar el modelo, agregar pruebas a los servicios, preparar el despliegue |
| 2 | Motor de riesgo y datos | Calibrar β y η con la bitácora real, calcular P(S\|F) de cada síntoma, alimentar el seed con los 46 registros |
| 3 | Panel del propietario (`app/src/app/panel`) | Pulir pantallas, filtros y búsqueda de buses, gráfico de km por semana |
| 4 | Pantallas del chofer (`app/src/app/chofer`) | Probar el GPS en ruta real, generar el APK, GPS en segundo plano (ver pendientes) |

### Forma de trabajar con git

- `main` siempre funciona. Nadie sube directo a `main`.
- Cada tarea en su rama: `feature/admin-filtros`, `fix/chofer-gps`, etc.
- Pull request y que otro del equipo lo revise antes de unir.
- Si cambian `schema.prisma`, creen la migración (`npx prisma migrate dev --name que-cambio`) y súbanla junto con el código.
- Los tipos de `app/src/app/panel/core/modelos.ts` y `app/src/app/chofer/core/modelos.ts` copian lo que devuelve el backend. Si cambian una respuesta del API, actualicen esos archivos también.

## Pendientes conocidos del MVP

- **GPS con la pantalla apagada:** `@capacitor/geolocation` solo lee el GPS con la app abierta. La app pide mantener la pantalla encendida durante el turno, pero si el chofer la apaga o cambia de app deja de contar. Para producción hace falta un plugin de segundo plano (por ejemplo `@capacitor-community/background-geolocation`).
- **Parámetros del modelo:** son provisionales (ver tabla arriba).
- **Despliegue:** falta elegir dónde publicar el backend y la base de datos, y poner las URLs reales en los `environment.prod.ts`.
- **Límites de intentos:** el login (10 fallos cada 15 min), el registro y la lectura de fotos (30 al día por empresa) se cuentan en memoria. Si el backend queda detrás de un proxy, hay que configurar `trust proxy` para que use la IP real.
- **Avisos por WhatsApp:** hoy llegan por la app; WhatsApp necesita una cuenta de empresa.
- **Pagos:** el registro y *Mi plan* muestran la vista de pago, pero todavía no cobran.
