/**
 * Para probar el APK con el backend en su computadora (npm run android:local).
 * Cambien la IP por la de la computadora: `ip a` en Linux. El celular debe estar en la misma wifi.
 */
export const environment = {
  apiUrl: 'http://192.168.1.20:3000/api',
  simulador: false,
  // celular.sh lo enciende si existe android/app/google-services.json
  push: false,
};
