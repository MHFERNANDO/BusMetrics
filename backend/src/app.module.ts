import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AdminModule } from './admin/admin.module';
import { AvisosModule } from './avisos/avisos.module';
import { AuthModule } from './auth/auth.module';
import { AuthGuard } from './auth/auth.guard';
import { ChoferModule } from './chofer/chofer.module';
import { HojasModule } from './hojas/hojas.module';
import { MantenimientosModule } from './mantenimientos/mantenimientos.module';
import { PlanModule } from './plan/plan.module';
import { PrismaModule } from './prisma/prisma.module';
import { RiesgoModule } from './riesgo/riesgo.module';
import { SaludController } from './salud.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    PlanModule,
    RiesgoModule,
    AvisosModule,
    AdminModule,
    ChoferModule,
    HojasModule,
    MantenimientosModule,
  ],
  controllers: [SaludController],
  // Todas las rutas exigen sesión salvo las marcadas con @Publica()
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
