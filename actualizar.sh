#!/usr/bin/env bash
# Pone al día la base de datos de desarrollo y enciende el backend.
# Uso:  bash actualizar.sh
# Guarda un respaldo antes de cambiar nada. Se puede correr las veces que quieran.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

paso=""
trap 'echo; echo "✗ Se detuvo en: $paso"; echo "  Copie lo que salió arriba. ${respaldo:+Su respaldo: $respaldo}"' ERR
decir() { paso="$1"; echo; echo "→ $1"; }

decir "Buscar podman o docker"
if command -v podman >/dev/null; then C=podman; elif command -v docker >/dev/null; then C=docker; else echo "No encontré podman ni docker."; false; fi

decir "Prender la base de datos"
if ! $C start busmetrics-db >/dev/null 2>&1; then $C compose up -d; fi
lista=no
for _ in $(seq 30); do
  if $C exec busmetrics-db pg_isready -q -U busmetrics -d busmetrics; then lista=si; break; fi
  sleep 1
done
[ "$lista" = si ]

decir "Guardar un respaldo"
destino="$HOME/respaldo-busmetrics-$(date +%Y%m%d-%H%M%S).sql"
$C exec busmetrics-db pg_dump -U busmetrics busmetrics > "$destino"
[ -s "$destino" ]
respaldo="$destino"
echo "  $respaldo"

cd backend
decir "Aplicar los cambios de la base"
npx prisma migrate deploy
decir "Actualizar el cliente de Prisma"
npx prisma generate
decir "Cargar el catálogo de piezas y los datos de ejemplo"
npx prisma db seed

decir "Comprobar el resultado"
r=$($C exec busmetrics-db psql -U busmetrics -d busmetrics -tAc "select (select count(*) from \"Pieza\") || ' piezas, zapatas con η de ' || (select eta::int from \"Pieza\" where clave='FRENOS_PASTILLAS') || ' km'")
echo "  $r"
[ "$r" = "17 piezas, zapatas con η de 16000 km" ]

trap - ERR
echo
echo "✓ Base de datos al día."
if (exec 3<>/dev/tcp/127.0.0.1/3000) 2>/dev/null; then
  echo "  El backend ya está prendido en otra terminal: ciérrelo ahí con Ctrl+C y corra 'npm run start:dev'."
else
  echo "  Prendo el backend. Para apagarlo: Ctrl+C."
  exec npm run start:dev
fi
