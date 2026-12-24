import { Controller, Get, Header, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../access/access.decorators';
import { HealthService, type Health } from './health.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** GET /v1/health : 200 si tout répond, 503 si la base ne répond pas. */
  @Get()
  @Header('Cache-Control', 'no-store')
  async read(): Promise<Health> {
    const health = await this.health.check();
    if (health.database !== 'ok') throw new ServiceUnavailableException(health);
    return health;
  }
}
