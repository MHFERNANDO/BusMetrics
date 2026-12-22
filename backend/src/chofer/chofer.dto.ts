import { IsEnum, IsInt, IsLatitude, IsLongitude, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { Sintoma } from '@prisma/client';

export class IniciarTurnoDto {
  @IsInt() busId!: number;
}

export class SumarKmDto {
  /** Kilómetros recorridos desde el último envío. Máximo 5 km por envío para descartar saltos de GPS. */
  @IsNumber() @Min(0.001) @Max(5) km!: number;
  @IsOptional() @IsLatitude() lat?: number;
  @IsOptional() @IsLongitude() lng?: number;
}

export class FinalizarTurnoDto {
  @IsOptional() @IsNumber() @Min(0) odometroFin?: number;
}

export class ReporteDto {
  @IsEnum(Sintoma) sintoma!: Sintoma;
}

export class MarcarVueltaDto {
  /** Número de vuelta de la hoja (1 = la primera). */
  @IsInt() @Min(1) @Max(40) vuelta!: number;
}
