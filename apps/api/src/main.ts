import { createApp } from './app';
import { ConfigError, readConfig } from './config';

try {
  const config = readConfig(process.env);
  const app = await createApp(config);
  await app.listen(config.port, config.host);
  console.log(`Serveur prêt : http://${config.host}:${String(config.port)}/v1/health`);
} catch (error) {
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
}
