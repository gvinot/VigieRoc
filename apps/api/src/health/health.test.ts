import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { testConfig } from '../testing/config';

describe('GET /v1/health sans base', () => {
  let app: INestApplication;
  beforeAll(async () => {
    // Le port 1 n'a pas de base : la connexion est refusée aussitôt.
    const databaseUrl = 'postgresql://app:secret@127.0.0.1:1/app';
    app = await createApp(testConfig(databaseUrl));
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
  });
  afterAll(async () => {
    await app.close();
  });

  it('démarre quand même et répond 503, sans donner la cause', async () => {
    const response = await fetch(`${await app.getUrl()}/v1/health`);
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ server: 'ok', database: 'unavailable' });
  });
});
