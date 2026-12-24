import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Limitador } from '../common/limitador';
import { Publica, UsuarioActual, UsuarioSesion } from '../common/decoradores';
import { AvisosService } from './avisos.service';

class DispositivoDto {
  @IsString() @MinLength(20) @MaxLength(4096) token!: string;
}

/** Avisos del usuario con la sesión abierta, sea propietario o conductor. */
@Controller('avisos')
export class AvisosController {
  private pruebas = new Limitador(10, 60 * 60_000, 'Ya envió varias pruebas. Intente más tarde.');

  constructor(private avisos: AvisosService) {}

  @Get()
  lista(@UsuarioActual() u: UsuarioSesion) {
    return this.avisos.lista(u.id);
  }

  @Patch('leidos')
  todosLeidos(@UsuarioActual() u: UsuarioSesion) {
    return this.avisos.marcarLeidos(u.id);
  }

  @Patch(':id/leido')
  leido(@UsuarioActual() u: UsuarioSesion, @Param('id', ParseIntPipe) id: number) {
    return this.avisos.marcarLeidos(u.id, id);
  }

  @Post('dispositivo')
  registrar(@UsuarioActual() u: UsuarioSesion, @Body() dto: DispositivoDto) {
    return this.avisos.registrarDispositivo(u.id, dto.token);
  }

  /** Al cerrar sesión. Es pública porque la sesión pudo haber vencido; el token solo lo conoce ese celular. */
  @Publica()
  @Post('dispositivo/quitar')
  quitar(@Body() dto: DispositivoDto) {
    return this.avisos.quitarDispositivo(dto.token);
  }

  @Post('prueba')
  prueba(@UsuarioActual() u: UsuarioSesion) {
    this.pruebas.revisar(String(u.id));
    this.pruebas.anotar(String(u.id));
    return this.avisos.prueba(u.id);
  }
}
