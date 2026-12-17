import { Module } from '@nestjs/common';
import { ChoferController } from './chofer.controller';
import { ChoferService } from './chofer.service';

@Module({ controllers: [ChoferController], providers: [ChoferService] })
export class ChoferModule {}
