import { Controller, Get } from '@nestjs/common';
import { Public } from '../../../auth/decorators/public/public.decorator.js';
import { type HealthStatus, IHealthController } from '../i.health.controller.js';

@Public()
@Controller('health')
export class HealthController extends IHealthController {
  @Get()
  public check(): HealthStatus {
    return { status: 'ok' };
  }
}
