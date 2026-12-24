import { createTestDatabase, type TestDatabase } from '@app/db/testing';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { testConfig } from '../testing/config';

describe('GET /v1/health avec une base', () => {
  let database: TestDatabase;
  let app: INestApplication;
  beforeAll(async () => {
    database = await createTestDatabase();
    app = await createApp(testConfig(database.url));
    await app.listen(0, '127.0.0.1');
  });
  afterAll(async () => {
    await app.close();
    await database.close();
  });

  it('répond 200 quand le serveur et la base répondent', async () => {
    const response = await fetch(`${await app.getUrl()}/v1/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ server: 'ok', database: 'ok' });
  });
});
