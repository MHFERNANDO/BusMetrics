import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { Roles, UsuarioActual, UsuarioSesion } from '../common/decoradores';
import { FinalizarTurnoDto, IniciarTurnoDto, MarcarVueltaDto, ReporteDto, SumarKmDto } from './chofer.dto';
import { ChoferService } from './chofer.service';

@Roles('CHOFER')
@Controller('chofer')
export class ChoferController {
  constructor(private chofer: ChoferService) {}

  @Get('buses')
  buses(@UsuarioActual() u: UsuarioSesion) {
    return this.chofer.buses(u);
  }

  @Get('turno')
  async turno(@UsuarioActual() u: UsuarioSesion) {
    return { turno: await this.chofer.turnoActivo(u) };
  }

  @Post('turnos')
  iniciar(@UsuarioActual() u: UsuarioSesion, @Body() dto: IniciarTurnoDto) {
    return this.chofer.iniciarTurno(u, dto.busId);
  }

  @Post('turnos/:id/km')
  km(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number, @Body() dto: SumarKmDto) {
    return this.chofer.sumarKm(u, id, dto);
  }

  @Post('turnos/:id/vueltas')
  marcar(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number, @Body() dto: MarcarVueltaDto) {
    return this.chofer.marcarVuelta(u, id, dto.vuelta);
  }

  @Post('turnos/:id/fin')
  fin(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number, @Body() dto: FinalizarTurnoDto) {
    return this.chofer.finalizarTurno(u, id, dto);
  }

  @Post('reportes')
  reportar(@UsuarioActual() u: UsuarioSesion, @Body() dto: ReporteDto) {
    return this.chofer.reportar(u, dto);
  }
}
