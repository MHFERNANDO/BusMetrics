import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Roles, UsuarioActual, UsuarioSesion } from '../common/decoradores';
import { Limitador } from '../common/limitador';
import { AsignarChoferDto, GuardarHojasDto, LeerFotoDto } from './hojas.dto';
import { HojasService } from './hojas.service';

/** Turnos que la cooperativa entrega a cada bus (hojas de ruta). */
@Controller()
export class HojasController {
  /** Cada lectura gasta cuota de la IA. */
  private fotos = new Limitador(30, 24 * 60 * 60_000, 'Llegó al límite de 30 fotos por día. Puede llenar la hoja a mano.');

  constructor(private hojas: HojasService) {}

  @Roles('ADMIN')
  @Get('admin/hojas')
  semana(
    @UsuarioActual() u: UsuarioSesion,
    @Query('busId', ParseIntPipe) busId: number,
    @Query('desde') desde?: string,
    @Query('dias') dias?: string,
  ) {
    return this.hojas.semana(u.empresaId, busId, desde, Number(dias) || 7);
  }

  @Roles('ADMIN')
  @Put('admin/hojas')
  guardar(@UsuarioActual() u: UsuarioSesion, @Body() dto: GuardarHojasDto) {
    return this.hojas.guardar(u.empresaId, dto);
  }

  @Roles('ADMIN')
  @Post('admin/hojas/leer-foto')
  leerFoto(@UsuarioActual() u: UsuarioSesion, @Body() dto: LeerFotoDto) {
    this.fotos.revisar(String(u.empresaId));
    this.fotos.anotar(String(u.empresaId));
    return this.hojas.leerFoto(dto.imagen, dto.tipo);
  }

  @Roles('ADMIN')
  @Patch('admin/hojas/:id/chofer')
  asignar(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number, @Body() dto: AsignarChoferDto) {
    return this.hojas.asignarChofer(u.empresaId, id, dto.choferId ?? null);
  }

  @Roles('ADMIN')
  @Delete('admin/hojas/:id')
  eliminar(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number) {
    return this.hojas.eliminar(u.empresaId, id);
  }

  @Roles('ADMIN')
  @Patch('admin/buses/:id/chofer-planta')
  choferPlanta(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number, @Body() dto: AsignarChoferDto) {
    return this.hojas.choferPlanta(u.empresaId, id, dto.choferId ?? null);
  }

  @Roles('CHOFER')
  @Get('chofer/mis-turnos')
  misTurnos(@UsuarioActual() u: UsuarioSesion, @Query('dias') dias?: string) {
    return this.hojas.misTurnos(u, Number(dias) || 7);
  }
}
