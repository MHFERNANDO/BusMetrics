import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { AuthGuard } from './auth/auth.guard';
import { ChoferModule } from './chofer/chofer.module';
import { PrismaModule } from './prisma/prisma.module';
import { RiesgoModule } from './riesgo/riesgo.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    RiesgoModule,
    AdminModule,
    ChoferModule,
  ],
  // Todas las rutas exigen sesión salvo las marcadas con @Publica()
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
