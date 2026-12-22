import { Module } from '@nestjs/common';
import { HojasController } from './hojas.controller';
import { HojasService } from './hojas.service';
import { LectorFotoService } from './lector-foto.service';

@Module({ controllers: [HojasController], providers: [HojasService, LectorFotoService] })
export class HojasModule {}
