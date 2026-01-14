import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { IdempotencyLog } from './entities/idempotency-log.entity';
import { OrderLineItem } from './entities/order-line-item.entity';
import { Order } from './entities/order.entity';
import { SyncEvent } from './entities/sync-event.entity';
import { WebhookModule } from './modules/webhook/webhook.module';
import { ShopifyModule } from './modules/shopify/shopify.module';
import { OrdersModule } from './modules/orders/orders.module';
import { EventsModule } from './modules/events/events.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      username: 'admin',
      password: 'password',
      database: 'fincart',
      entities: [Order, OrderLineItem, SyncEvent, IdempotencyLog],
      synchronize: true, // For development only
      logging: true,
    }),
    BullModule.forRoot({
      connection: {
        host: 'localhost',
        port: 6379,
      },
    }),
    WebhookModule,
    ShopifyModule,
    OrdersModule,
    EventsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
