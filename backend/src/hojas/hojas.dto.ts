import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested,
} from 'class-validator';
import { FORMATO_DIA } from './fechas';

export class HojaDto {
  @Matches(FORMATO_DIA, { message: 'La fecha debe tener el formato AAAA-MM-DD' }) fecha!: string;
  @IsString() @MaxLength(120) ruta!: string;
  @IsBoolean() descansa!: boolean;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) paradas!: string[];
  /** Horas de cada vuelta, en el mismo orden que paradas. Se validan en el servicio. */
  @IsArray() @ArrayMaxSize(40) vueltas!: string[][];
  /** null = chofer de planta. Si no se envía, se conserva el que ya tenía ese día. */
  @IsOptional() @IsInt() choferId?: number | null;
  @IsOptional() @IsString() @MaxLength(200) nota?: string;
}

export class GuardarHojasDto {
  @IsInt() busId!: number;
  @IsArray() @ArrayMaxSize(31) @ValidateNested({ each: true }) @Type(() => HojaDto) hojas!: HojaDto[];
}

export class AsignarChoferDto {
  /** null = sin chofer asignado (en una hoja: vuelve al chofer de planta). */
  @IsOptional() @IsInt() choferId?: number | null;
}

export class LeerFotoDto {
  /** Imagen en base64 (sin el prefijo data:). El panel la reduce antes de enviarla. */
  @IsString() @MinLength(100) @MaxLength(8_000_000) imagen!: string;
  @IsIn(['image/jpeg', 'image/png', 'image/webp']) tipo!: 'image/jpeg' | 'image/png' | 'image/webp';
}
