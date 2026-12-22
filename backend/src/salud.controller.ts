import { Controller, Get } from '@nestjs/common';
import { Publica } from './common/decoradores';

/** GET /api: para comprobar rápido que el backend está prendido. */
@Controller()
export class SaludController {
  @Publica()
  @Get()
  salud() {
    return { ok: true, servicio: 'BusMetrics API', hora: new Date().toISOString() };
  }
}
