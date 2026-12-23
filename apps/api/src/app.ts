import 'reflect-metadata';
import { Module, type DynamicModule, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Config } from './config';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';

/** Un module par domaine métier s'ajoutera ici (phase D). */
@Module({})
export class AppModule {
  static forConfig(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [DatabaseModule.forUrl(config.databaseUrl), HealthModule],
    };
  }
}

/** L'application prête à écouter : la même pour le serveur et pour les tests. */
export async function createApp(config: Config): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.forConfig(config));
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
  return app;
}
