import { Global, Module } from '@nestjs/common';
import { AvisosController } from './avisos.controller';
import { AvisosService } from './avisos.service';
import { FirebaseService } from './firebase.service';
import { VigilanteService } from './vigilante.service';

@Global()
@Module({
  controllers: [AvisosController],
  providers: [FirebaseService, AvisosService, VigilanteService],
  exports: [AvisosService, VigilanteService],
})
export class AvisosModule {}
