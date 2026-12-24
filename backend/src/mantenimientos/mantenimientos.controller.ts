import { Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { TipoMantenimiento } from '@prisma/client';
import { Roles, UsuarioActual, UsuarioSesion } from '../common/decoradores';
import { MantenimientosService } from './mantenimientos.service';

class FiltrosDto {
  @IsOptional() @Type(() => Number) @IsInt() busId?: number;
  @IsOptional() @Type(() => Number) @IsInt() piezaId?: number;
  @IsOptional() @IsEnum(TipoMantenimiento) tipo?: TipoMantenimiento;
  @IsOptional() @IsString() desde?: string;
  @IsOptional() @IsString() hasta?: string;
}

@Roles('ADMIN')
@Controller('admin')
export class MantenimientosController {
  constructor(private servicio: MantenimientosService) {}

  @Get('mantenimientos')
  historial(@UsuarioActual() u: UsuarioSesion, @Query() filtros: FiltrosDto) {
    return this.servicio.historial(u.empresaId, filtros);
  }

  @Get('mantenimientos/sugerencias')
  sugerencias(@UsuarioActual() u: UsuarioSesion) {
    return this.servicio.sugerencias(u.empresaId);
  }

  @Get('duracion')
  duracion(@UsuarioActual() u: UsuarioSesion) {
    return this.servicio.duracion(u.empresaId);
  }

  /** Solo para el equipo: apagada salvo que el .env diga VISTA_TECNICA="si". */
  @Get('modelo')
  modelo(@UsuarioActual() u: UsuarioSesion) {
    if (process.env.VISTA_TECNICA !== 'si') throw new NotFoundException('La vista técnica está apagada');
    return this.servicio.modelo(u.empresaId);
  }
}
