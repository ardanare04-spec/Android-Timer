import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SessionsGateway } from './sessions.gateway';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET,
    }),
  ],
  providers: [SessionsGateway],
  exports: [SessionsGateway],
})
export class WebsocketModule {}
