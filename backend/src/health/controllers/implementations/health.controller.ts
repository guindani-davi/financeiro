import { Controller, Get } from '@nestjs/common';
import { type HealthStatus, IHealthController } from '../i.health.controller.js';

@Controller('health')
export class HealthController extends IHealthController {
  @Get()
  public check(): HealthStatus {
    return { status: 'ok' };
  }
}
