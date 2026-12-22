import { Body, Controller, Get, Patch } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { Publica, Roles, UsuarioActual, UsuarioSesion } from '../common/decoradores';
import { PlanService } from './plan.service';
import { cotizar, MAX_BUSES_PLAN } from './precios';

class CambiarPlanDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_BUSES_PLAN) buses!: number;
}

@Controller()
export class PlanController {
  constructor(private plan: PlanService) {}

  /** Precios públicos para la página de registro. */
  @Publica()
  @Get('plan/precios')
  precios() {
    return cotizar(1);
  }

  @Roles('ADMIN')
  @Get('admin/plan')
  resumen(@UsuarioActual() u: UsuarioSesion) {
    return this.plan.resumen(u.empresaId);
  }

  @Roles('ADMIN')
  @Patch('admin/plan')
  cambiar(@UsuarioActual() u: UsuarioSesion, @Body() dto: CambiarPlanDto) {
    return this.plan.cambiar(u.empresaId, dto.buses);
  }
}
