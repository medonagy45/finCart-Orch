import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { WebhookController } from './webhook.controller';
import { WebhookProcessor } from './webhook.processor';
import { IdempotencyLog } from '../../entities/idempotency-log.entity';
import { Order } from '../../entities/order.entity';
import { OrderLineItem } from '../../entities/order-line-item.entity';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([IdempotencyLog, Order, OrderLineItem]),
    EventsModule,
    BullModule.registerQueue({
      name: 'shopify-sync',
    }),
  ],
  controllers: [WebhookController],
  providers: [WebhookProcessor],
  exports: [BullModule],
})
export class WebhookModule {}