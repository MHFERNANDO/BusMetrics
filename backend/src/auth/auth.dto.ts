import { Type } from 'class-transformer';
import { IsEmail, IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { MAX_BUSES_PLAN } from '../plan/precios';

export class LoginDto {
  @IsEmail({}, { message: 'Escriba un correo válido' })
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}

/** Alta de un propietario nuevo: crea su cuenta (empresa) y su usuario administrador. */
export class RegistroDto {
  @IsString() @MinLength(2, { message: 'Escriba su nombre' }) @MaxLength(80) nombre!: string;
  @IsEmail({}, { message: 'Escriba un correo válido' }) email!: string;
  @IsString() @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' }) @MaxLength(72) password!: string;
  /** Nombre con el que aparece su flota en BusMetrics (por ejemplo, "Transportes Martínez"). */
  @IsString() @MinLength(2, { message: 'Escriba el nombre de su flota' }) @MaxLength(80) empresa!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_BUSES_PLAN) buses!: number;
}
