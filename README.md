# BusMetrics: MVP

Mantenimiento predictivo para buses urbanos. El chofer usa una app en su celular que cuenta los kilómetros por GPS y le deja reportar fallas con un toque. El administrador ve en un panel web qué bus mandar al taller.

## Estructura

```
BusMetrics/
├── backend/   API en NestJS + PostgreSQL (Prisma). Login, roles y motor de riesgo.
├── admin/     Panel web del administrador (Angular).
├── chofer/    App móvil del chofer (Angular + Ionic + Capacitor → APK de Android).
└── docker-compose.yml   Base de datos PostgreSQL para desarrollo.
```

Todo es TypeScript, así que cualquiera del equipo puede moverse entre las tres partes.

```
 App chofer (Ionic)  ──┐
                       ├──►  API NestJS  ──►  PostgreSQL
 Panel admin (Angular) ┘     /api/chofer/*      (Prisma)
                             /api/admin/*
                             /api/auth/login
```

## Requisitos

- Node.js 20 o 22
- Podman o Docker para la base de datos. En Fedora usen Podman: `sudo dnf install podman-compose` y cambien `docker compose` por `podman compose`. Si no quieren contenedores, sirve un PostgreSQL instalado a mano.
- Para el APK: Android Studio

## Arrancar en desarrollo

Abran tres terminales.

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

**2. Panel del administrador**

```bash
cd admin
npm install
npm start                       # http://localhost:4200
```

**3. App del chofer (en el navegador)**

```bash
cd chofer
npm install
npm start                       # http://localhost:8100
```

### Usuarios de prueba (los crea el seed)

| Rol    | Correo                | Clave         |
|--------|-----------------------|---------------|
| Admin  | admin@busmetrics.ec   | busmetrics123 |
| Chofer | luis@busmetrics.ec    | busmetrics123 |
| Chofer | maria@busmetrics.ec   | busmetrics123 |

### Probar el caso del informe

1. Entren al panel como admin: BUS-01 aparece en **Preventivo** (frenos al 55%).
2. Entren a la app como Luis, elijan BUS-01 y toquen **Vibra al frenar**.
3. Recarguen el panel: BUS-01 pasa a **Mandar al taller** (frenos al 78%).
4. En el detalle del bus registren un mantenimiento de "Frenos y zapatas": el contador vuelve a cero y el reporte queda como revisado.

En la app del chofer, en modo desarrollo, hay un botón **Simular 250 m** para sumar kilómetros sin moverse.

## Probar la app en un celular real

1. Celular y computadora en la misma red wifi.
2. Averigüen la IP de la computadora (`ip a` en Linux, `ipconfig` en Windows), por ejemplo `192.168.1.20`.
3. En `chofer/src/environments/environment.ts` cambien `apiUrl` a `http://192.168.1.20:3000/api`.
4. En `backend/.env` agreguen `http://192.168.1.20:8100` a `CORS_ORIGINS`.
5. Opción rápida, en el navegador del celular: `npm run start:red` y abran `http://192.168.1.20:8100`. El GPS del navegador solo funciona con https o en localhost, así que para el GPS real usen el APK.
6. APK:
   ```bash
   cd chofer
   npx cap add android      # solo la primera vez
   npm run android          # compila, sincroniza y abre Android Studio
   ```
   En Android Studio, conecten el celular y denle a Run.

## El motor de riesgo

Está en `backend/src/riesgo/riesgo.ts`, con pruebas en `riesgo.spec.ts` (`npm test` dentro de `backend`).

- **Weibull:** `F(t) = 1 − e^(−(t/η)^β)`, donde `t` son los km desde que se cambió la pieza.
- **Bayes:** si el chofer reportó el síntoma de esa pieza y todavía no se atendió, `P(F|S) = P(S|F)·P(F) / [P(S|F)·P(F) + P(S|¬F)·(1−P(F))]`.
- **Estados:** riesgo ≥ 70% → *Mandar al taller*; ≥ 40% → *Preventivo*; menos → *Óptimo*.
- **Km restantes:** los km que faltan para que la pieza llegue al 70%.

Los parámetros de cada pieza (β, η, sensibilidad, falsa alarma) están en la tabla `Pieza` y se cargan en `prisma/seed.ts`. Son los del informe y del prototipo. Hay que recalibrarlos con los datos que vayan juntando las flotas.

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
| GET | `/auth/yo` | todos | Usuario de la sesión |
| GET | `/admin/flota` | ADMIN | Resumen y salud de todos los buses |
| GET | `/admin/piezas` | ADMIN | Catálogo de piezas |
| GET | `/admin/buses/:id` | ADMIN | Detalle: piezas, reportes, mantenimientos, turnos |
| POST | `/admin/buses` | ADMIN | Crear bus |
| PATCH | `/admin/buses/:id` | ADMIN | Editar o desactivar bus |
| PATCH | `/admin/buses/:id/piezas/:piezaId` | ADMIN | Corregir km desde el último cambio |
| GET/POST | `/admin/choferes` | ADMIN | Listar y crear choferes |
| PATCH | `/admin/choferes/:id` | ADMIN | Quitar o devolver acceso, cambiar clave |
| GET | `/admin/reportes?pendientes=true` | ADMIN | Reportes de choferes |
| PATCH | `/admin/reportes/:id/atender` | ADMIN | Marcar reporte como revisado |
| POST | `/admin/mantenimientos` | ADMIN | Registrar mantenimiento (reinicia la pieza) |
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
| 3 | Panel admin | Pulir pantallas, filtros y búsqueda de buses, gráfico de km por semana |
| 4 | App chofer | Probar el GPS en ruta real, generar el APK, GPS en segundo plano (ver pendientes) |

### Forma de trabajar con git

- `main` siempre funciona. Nadie sube directo a `main`.
- Cada tarea en su rama: `feature/admin-filtros`, `fix/chofer-gps`, etc.
- Pull request y que otro del equipo lo revise antes de unir.
- Si cambian `schema.prisma`, creen la migración (`npx prisma migrate dev --name que-cambio`) y súbanla junto con el código.
- Los tipos de `admin/src/app/core/modelos.ts` y `chofer/src/app/core/modelos.ts` copian lo que devuelve el backend. Si cambian una respuesta del API, actualicen esos archivos también.

## Pendientes conocidos del MVP

- **GPS con la pantalla apagada:** `@capacitor/geolocation` solo lee el GPS con la app abierta. Para producción hace falta un plugin de segundo plano (por ejemplo `@capacitor-community/background-geolocation`) o mantener la pantalla encendida durante el turno.
- **Parámetros del modelo:** son provisionales (ver tabla arriba).
- **Despliegue:** falta elegir dónde publicar el backend y la base de datos, y poner las URLs reales en los `environment.prod.ts`.
- **Notificaciones** al dueño cuando un bus pasa a rojo (WhatsApp o push).
- **Registro de nuevas cooperativas:** por ahora las empresas y su primer admin se crean desde el seed o con `npx prisma studio`.
