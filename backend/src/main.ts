import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Con la clave de ejemplo (es pública, está en el repositorio) cualquiera podría crear una sesión falsa
  if (!process.env.JWT_SECRET || /^cambie-esto/.test(process.env.JWT_SECRET)) {
    if (process.env.NODE_ENV === 'production') throw new Error('Cambie JWT_SECRET en el .env antes de publicar.');
    console.warn('Aviso: JWT_SECRET sigue con el valor de ejemplo. Cámbielo en backend/.env antes de publicar.');
  }
  // Las fotos de las hojas de turnos llegan en base64 (el panel las reduce antes a ~1 MB)
  app.useBodyParser('json', { limit: '10mb' });
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:4200').split(',').map((o) => o.trim()),
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  const port = Number(process.env.PORT ?? 3000);
  // 0.0.0.0 para que el celular del chofer pueda conectarse por la red local
  await app.listen(port, '0.0.0.0');
  console.log(`BusMetrics API escuchando en http://localhost:${port}/api`);
}
bootstrap();
