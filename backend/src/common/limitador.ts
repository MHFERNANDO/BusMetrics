import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Límite de intentos en memoria. Alcanza para un solo servidor;
 * con varios hay que guardar la cuenta en un lugar compartido (Redis o la base).
 */
export class Limitador {
  private cuentas = new Map<string, { n: number; hasta: number }>();

  constructor(private max: number, private ventanaMs: number, private mensaje: string) {}

  /** Lanza 429 si esa clave ya llegó al límite. */
  revisar(clave: string) {
    const c = this.cuentas.get(clave);
    if (c && c.hasta > Date.now() && c.n >= this.max) {
      throw new HttpException(this.mensaje, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  anotar(clave: string) {
    const ahora = Date.now();
    if (this.cuentas.size > 5000) {
      for (const [k, v] of this.cuentas) if (v.hasta <= ahora) this.cuentas.delete(k);
    }
    const c = this.cuentas.get(clave);
    if (c && c.hasta > ahora) c.n++;
    else this.cuentas.set(clave, { n: 1, hasta: ahora + this.ventanaMs });
  }

  olvidar(clave: string) {
    this.cuentas.delete(clave);
  }
}
