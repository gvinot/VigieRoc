import 'reflect-metadata';
import { Module, type DynamicModule, type INestApplication, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { AccessModule } from './access/access.module';
import type { Config } from './config';
import { ConfigModule } from './config.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { ProblemFilter } from './http/problem';

/** Un module par domaine métier s'ajoutera ici (phase D). */
@Module({})
export class AppModule {
  static forConfig(config: Config, extraModules: readonly Type[] = []): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forConfig(config),
        DatabaseModule.forUrl(config.databaseUrl),
        AccessModule,
        HealthModule,
        ...extraModules,
      ],
    };
  }
}

/**
 * L'application prête à écouter : la même pour le serveur et pour les tests, qui y ajoutent au
 * besoin des modules à eux.
 */
export async function createApp(
  config: Config,
  extraModules: readonly Type[] = [],
): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forConfig(config, extraModules),
  );
  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new ProblemFilter());
  if (config.trustedProxy !== undefined) app.set('trust proxy', config.trustedProxy);
  // Les réponses parlent de personnes et de droits : aucun cache ne les garde.
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.enableShutdownHooks();
  return app;
}
