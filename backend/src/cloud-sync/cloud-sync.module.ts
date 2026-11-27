import { Module } from '@nestjs/common';
import { CloudSyncService } from './cloud-sync.service';
import { CloudSyncController } from './cloud-sync.controller';

@Module({
  providers: [CloudSyncService],
  controllers: [CloudSyncController],
  exports: [CloudSyncService],
})
export class CloudSyncModule {}
