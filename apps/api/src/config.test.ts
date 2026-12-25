import { describe, expect, it } from 'vitest';
import { ConfigError, readConfig } from './config';

const DATABASE_URL = 'postgresql://app:secret@localhost:5432/app';
const APP_ORIGIN = 'https://materiel.example';
const AUTH_SECRET = 'jamais-dans-un-message-'.repeat(2);
const REQUIRED = { DATABASE_URL, APP_ORIGIN, AUTH_SECRET };

function messageOf(environment: Record<string, string>): string {
  try {
    readConfig(environment);
  } catch (error) {
    if (error instanceof ConfigError) return error.message;
    throw error;
  }
  return 'acceptée';
}

describe('readConfig', () => {
  it('lit les variables, avec une adresse et un port par défaut', () => {
    expect(readConfig(REQUIRED)).toEqual({
      databaseUrl: DATABASE_URL,
      host: '127.0.0.1',
      port: 3000,
      appOrigin: APP_ORIGIN,
      authSecret: AUTH_SECRET,
    });
    expect(
      readConfig({
        ...REQUIRED,
        API_HOST: '0.0.0.0',
        API_PORT: '8080',
        API_TRUSTED_PROXY: 'loopback',
        APP_ORIGIN: 'http://localhost:5173',
      }),
    ).toMatchObject({
      host: '0.0.0.0',
      port: 8080,
      trustedProxy: 'loopback',
      appOrigin: 'http://localhost:5173',
    });
  });

  it.each<[string, Record<string, string>, string]>([
    ['base absente', {}, 'DATABASE_URL : manque'],
    ['base vide', { DATABASE_URL: '' }, 'DATABASE_URL : doit être une adresse PostgreSQL'],
    ['autre base', { DATABASE_URL: 'mysql://a@b/c' }, 'DATABASE_URL : doit être une adresse'],
    ['port en lettres', { DATABASE_URL, API_PORT: 'web' }, 'API_PORT : doit être un nombre'],
    ['port vide', { DATABASE_URL, API_PORT: '' }, 'API_PORT : doit être entre 1 et 65535'],
    ['port trop grand', { DATABASE_URL, API_PORT: '70000' }, 'API_PORT : doit être entre 1'],
    ['origine absente', { DATABASE_URL }, 'APP_ORIGIN : manque'],
    ['origine sans HTTPS', { APP_ORIGIN: 'http://club.example' }, 'APP_ORIGIN : doit être'],
    ['origine avec un chemin', { APP_ORIGIN: 'https://club.example/' }, 'APP_ORIGIN : doit être'],
    ['secret absent', { DATABASE_URL }, 'AUTH_SECRET : manque'],
    ['secret trop court', { AUTH_SECRET: 'court' }, 'AUTH_SECRET : doit avoir au moins 32'],
  ])('refuse et nomme la variable : %s', (_title, environment, expected) => {
    expect(messageOf(environment)).toContain(expected);
  });

  it('nomme toutes les variables fausses à la fois, sans écrire leur valeur', () => {
    const message = messageOf({
      DATABASE_URL: 'http://app:secret@localhost',
      API_PORT: '0',
      AUTH_SECRET: 'secret',
    });
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('AUTH_SECRET');
    expect(message).toContain('API_PORT');
    expect(message).not.toContain('secret');
  });
});
