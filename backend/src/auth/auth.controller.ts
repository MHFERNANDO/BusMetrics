import { Body, Controller, Get, HttpException, Ip, Post } from '@nestjs/common';
import { Publica, UsuarioActual, UsuarioSesion } from '../common/decoradores';
import { Limitador } from '../common/limitador';
import { LoginDto, RegistroDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  private fallos = new Limitador(10, 15 * 60_000, 'Demasiados intentos. Espere 15 minutos y vuelva a probar.');
  private registros = new Limitador(10, 60 * 60_000, 'Se crearon muchas cuentas desde esta conexión. Intente más tarde.');

  constructor(private auth: AuthService) {}

  @Publica()
  @Post('login')
  async login(@Body() dto: LoginDto, @Ip() ip: string) {
    const clave = `${dto.email.toLowerCase().trim()}|${ip}`;
    this.fallos.revisar(clave);
    try {
      const sesion = await this.auth.login(dto.email, dto.password);
      this.fallos.olvidar(clave);
      return sesion;
    } catch (e) {
      // Solo cuentan las claves equivocadas, no un error del servidor
      if (e instanceof HttpException) this.fallos.anotar(clave);
      throw e;
    }
  }

  @Publica()
  @Post('registro')
  registro(@Body() dto: RegistroDto, @Ip() ip: string) {
    this.registros.revisar(ip);
    this.registros.anotar(ip);
    return this.auth.registro(dto);
  }

  @Get('yo')
  yo(@UsuarioActual() usuario: UsuarioSesion) {
    return usuario;
  }
}
