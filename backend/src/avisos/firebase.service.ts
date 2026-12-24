import { Injectable, Logger } from '@nestjs/common';
import { createSign } from 'crypto';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';

interface Clave {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface MensajePush {
  titulo: string;
  cuerpo: string;
  /** Pantalla que se abre al tocar el aviso. */
  ruta?: string | null;
  /** Avisos con la misma etiqueta se reemplazan en la barra del celular. */
  etiqueta?: string;
}

/**
 * Envía notificaciones a los celulares por Firebase Cloud Messaging (API HTTP v1).
 * La clave de servicio se descarga de la consola de Firebase y se guarda como backend/firebase-clave.json
 * (o donde diga FIREBASE_CLAVE). Sin ella todo funciona igual, pero los avisos quedan solo en la campanita.
 */
@Injectable()
export class FirebaseService {
  private log = new Logger('Notificaciones');
  private clave = this.leerClave();
  private acceso: { token: string; hasta: number } | null = null;

  get activo() {
    return this.clave != null;
  }

  private leerClave(): Clave | null {
    // También sirve el nombre con el que la descarga Firebase (proyecto-firebase-adminsdk-xxxx.json)
    const ruta = resolve(
      process.env.FIREBASE_CLAVE || readdirSync('.').find((f) => /firebase-adminsdk.*\.json$/.test(f)) || 'firebase-clave.json',
    );
    if (!existsSync(ruta)) {
      this.log.warn('Sin firebase-clave.json: los avisos se ven dentro de la app, pero no llegan con la app cerrada.');
      return null;
    }
    try {
      const c = JSON.parse(readFileSync(ruta, 'utf8')) as Clave;
      if (!c.project_id || !c.client_email || !c.private_key) throw new Error('le faltan datos');
      this.log.log(`Notificaciones activas (proyecto ${c.project_id})`);
      return c;
    } catch (e) {
      this.log.error(`No se pudo usar la clave de Firebase: ${(e as Error).message}`);
      return null;
    }
  }

  /** Token de acceso de Google, firmado con la clave de servicio. Dura una hora y se reutiliza. */
  private async tokenAcceso(c: Clave) {
    if (this.acceso && this.acceso.hasta > Date.now() + 60_000) return this.acceso.token;
    const ahora = Math.floor(Date.now() / 1000);
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const datos = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
      iss: c.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: ahora,
      exp: ahora + 3600,
    })}`;
    const firma = createSign('RSA-SHA256').update(datos).sign(c.private_key, 'base64url');
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${datos}.${firma}` }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`Google no aceptó la clave (${r.status}). ¿Está bien la hora de la computadora?`);
    const j = (await r.json()) as { access_token: string; expires_in: number };
    this.acceso = { token: j.access_token, hasta: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  /** Envía a cada celular. Devuelve cuántos salieron y los tokens que ya no existen (app desinstalada). */
  async enviar(tokens: string[], m: MensajePush): Promise<{ enviados: number; vencidos: string[] }> {
    if (!this.clave || !tokens.length) return { enviados: 0, vencidos: [] };
    const acceso = await this.tokenAcceso(this.clave);
    const url = `https://fcm.googleapis.com/v1/projects/${this.clave.project_id}/messages:send`;
    const vencidos: string[] = [];
    let enviados = 0;
    await Promise.all(
      tokens.map(async (token) => {
        try {
          const r = await fetch(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${acceso}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: {
                token,
                notification: { title: m.titulo, body: m.cuerpo },
                data: { ruta: m.ruta ?? '' },
                android: {
                  priority: 'HIGH',
                  notification: { channel_id: 'avisos', color: '#C8102E', ...(m.etiqueta ? { tag: m.etiqueta } : {}) },
                },
              },
            }),
            signal: AbortSignal.timeout(10_000),
          });
          if (r.ok) {
            enviados++;
            return;
          }
          const detalle = await r.text();
          if (r.status === 404 || detalle.includes('UNREGISTERED')) vencidos.push(token);
          else this.log.error(`Firebase respondió ${r.status}: ${detalle.slice(0, 200)}`);
        } catch (e) {
          this.log.error(`No se pudo enviar un aviso: ${(e as Error).message}`);
        }
      }),
    );
    return { enviados, vencidos };
  }
}
