import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { MqttService } from './mqtt.service';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('mqtt')
@ApiBearerAuth()
@Controller({ path: 'mqtt', version: '1' })
export class MqttController {
  constructor(private mqttService: MqttService) {}

  @Get('status')
  @Roles(UserRole.ADMIN)
  getStatus() {
    return { connected: this.mqttService.connected };
  }
}
