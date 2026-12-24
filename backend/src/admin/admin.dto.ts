import { Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { TipoMantenimiento } from '@prisma/client';

export class PiezaInicialDto {
  @IsInt() piezaId!: number;
  /** Kilómetros que lleva la pieza desde su último cambio. */
  @IsNumber() @Min(0) kmDesdeCambio!: number;
}

export class CrearBusDto {
  @IsString() @MinLength(1) @MaxLength(30) codigo!: string;
  @IsOptional() @IsString() @MaxLength(15) placa?: string;
  @IsOptional() @IsString() @MaxLength(80) linea?: string;
  @IsOptional() @IsNumber() @Min(0) kmTotal?: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => PiezaInicialDto)
  piezas?: PiezaInicialDto[];
}

export class EditarBusDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(30) codigo?: string;
  @IsOptional() @IsString() @MaxLength(15) placa?: string;
  @IsOptional() @IsString() @MaxLength(80) linea?: string;
  /** Corrige la lectura del odómetro. Las piezas conservan sus km de uso. */
  @IsOptional() @IsNumber() @Min(0) @Max(5_000_000) kmTotal?: number;
  @IsOptional() @IsBoolean() activo?: boolean;
}

export class AjustarPiezaDto {
  @IsNumber() @Min(0) kmDesdeCambio!: number;
}

export class CrearChoferDto {
  @IsString() @MinLength(2) @MaxLength(80) nombre!: string;
  @IsEmail({}, { message: 'Escriba un correo válido' }) email!: string;
  @IsString() @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' }) password!: string;
}

export class EditarChoferDto {
  @IsOptional() @IsString() @MinLength(2) nombre?: string;
  @IsOptional() @IsBoolean() activo?: boolean;
  @IsOptional() @IsString() @MinLength(6) password?: string;
}

export class CrearMantenimientoDto {
  @IsInt() busId!: number;
  /** Si se cambió una pieza del catálogo, su contador vuelve a cero. */
  @IsOptional() @IsInt() piezaId?: number;
  @IsEnum(TipoMantenimiento) tipo!: TipoMantenimiento;
  @IsString() @MinLength(3) @MaxLength(300) descripcion!: string;
  @IsOptional() @IsString() @MaxLength(120) repuesto?: string;
  /** Taller o mecánico que hizo el trabajo. */
  @IsOptional() @IsString() @MaxLength(120) taller?: string;
  /** Dónde se compró el repuesto. */
  @IsOptional() @IsString() @MaxLength(120) proveedor?: string;
  @IsNumber() @Min(0) @Max(100000) costo!: number;
}
