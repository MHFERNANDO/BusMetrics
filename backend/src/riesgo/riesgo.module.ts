import { Global, Module } from '@nestjs/common';
import { RiesgoService } from './riesgo.service';

@Global()
@Module({ providers: [RiesgoService], exports: [RiesgoService] })
export class RiesgoModule {}
