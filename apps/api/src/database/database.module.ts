import { createDatabase, type DatabaseHandle } from '@app/db';
import {
  Global,
  Inject,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';

const DATABASE_HANDLE = Symbol('DATABASE_HANDLE');

/** La base, à injecter avec `@Inject(DATABASE) private readonly db: Database`. */
export const DATABASE = Symbol('DATABASE');

/** Le groupe de connexions de l'instance, ouvert une fois et fermé à l'arrêt. */
@Global()
@Module({})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_HANDLE) private readonly handle: DatabaseHandle) {}

  static forUrl(url: string): DynamicModule {
    return {
      module: DatabaseModule,
      providers: [
        { provide: DATABASE_HANDLE, useFactory: () => createDatabase(url) },
        {
          provide: DATABASE,
          useFactory: (handle: DatabaseHandle) => handle.db,
          inject: [DATABASE_HANDLE],
        },
      ],
      exports: [DATABASE],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.handle.close();
  }
}
