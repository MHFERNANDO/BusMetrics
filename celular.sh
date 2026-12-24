#!/usr/bin/env bash
# Prepara la app para probarla en un celular Android con el backend de esta computadora.
# Uso:  bash celular.sh            detecta la IP sola
#       bash celular.sh 192.168.1.20   si quieren indicarla
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/app"
trap 'echo; echo "✗ Algo falló. Copie lo que salió arriba."' ERR

IP="${1:-$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')}"
if [ -z "$IP" ]; then echo "✗ No encontré la IP. Conéctese a la wifi o corra: bash celular.sh SU_IP"; trap - ERR; exit 1; fi
echo "→ IP de esta computadora: $IP"

if (exec 3<>"/dev/tcp/$IP/3000") 2>/dev/null; then
  echo "  El backend responde en http://$IP:3000/api"
else
  echo "  Aviso: el backend no está prendido. Préndalo en otra terminal con: bash actualizar.sh"
fi

[ -d node_modules/@capacitor/push-notifications ] || npm install

# La IP se pone solo mientras se compila; el archivo queda como estaba para no ensuciar git
CONF=src/environments/environment.celular.ts
COPIA="$(mktemp)"; cp "$CONF" "$COPIA"
trap 'cat "$COPIA" > "$CONF"; rm -f "$COPIA"' EXIT
sed -i "s#http://[0-9.]*:3000/api#http://$IP:3000/api#" "$CONF"
if [ -f android/app/google-services.json ]; then
  if ! grep -q '"ec.busmetrics.chofer"' android/app/google-services.json; then
    echo "✗ google-services.json es de otra app. En Firebase, el paquete debe ser ec.busmetrics.chofer"; false
  fi
  sed -i "s/push: false/push: true/" "$CONF"
  echo "  Notificaciones: encendidas"
else
  echo "  Notificaciones: apagadas (falta app/android/app/google-services.json)"
fi

echo "→ Compilar la app"
npx ng build --configuration production,celular
echo "→ Pasarla al proyecto de Android"
npx cap sync android

echo
echo "✓ Lista. En el navegador del celular abra primero http://$IP:3000/api"
echo "  Si sale \"ok\":true, el celular sí llega a la computadora."
for S in "${CAPACITOR_ANDROID_STUDIO_PATH:-}" "$HOME/android-studio/bin/studio.sh" "$HOME/android-studio/bin/studio" /opt/android-studio/bin/studio.sh /usr/local/android-studio/bin/studio.sh; do
  if [ -n "$S" ] && [ -x "$S" ]; then
    echo "  Abro Android Studio: espere a que termine abajo y presione ▶ Run."
    nohup "$S" "$PWD/android" >/dev/null 2>&1 &
    exit 0
  fi
done
echo "  No encontré Android Studio. Ábralo y elija Open: $PWD/android"
