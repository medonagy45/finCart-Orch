import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { WebhookController } from './webhook.controller';
import { WebhookProcessor } from './webhook.processor';
import { IdempotencyLog } from '../../entities/idempotency-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([IdempotencyLog]),
    BullModule.registerQueue({
      name: 'shopify-sync',
    }),
  ],
  controllers: [WebhookController],
  providers: [WebhookProcessor],
  exports: [BullModule],
})
export class WebhookModule {}