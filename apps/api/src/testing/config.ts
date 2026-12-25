import type { Config } from '../config';

export const APP_ORIGIN = 'https://materiel.example';

export function testConfig(databaseUrl: string): Config {
  return {
    databaseUrl,
    host: '127.0.0.1',
    port: 0,
    appOrigin: APP_ORIGIN,
    authSecret: 'secret-de-test-secret-de-test-secret-de-test',
    // Le test joue le serveur mandataire : il donne à chaque navigateur sa propre adresse IP.
    trustedProxy: 'loopback',
  };
}
