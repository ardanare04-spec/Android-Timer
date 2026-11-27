import { Controller, Get } from '@nestjs/common';
import { Public } from '../decorators/public.decorator';

@Controller({ path: 'health', version: '1' })
export class HealthController {
  @Public()
  @Get()
  check() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'billing-timer-backend',
      version: process.env.npm_package_version ?? '1.0.0',
    };
  }
}
