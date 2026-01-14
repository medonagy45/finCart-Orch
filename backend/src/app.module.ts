import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { IdempotencyLog } from './entities/idempotency-log.entity';
import { OrderLineItem } from './entities/order-line-item.entity';
import { Order } from './entities/order.entity';
import { SyncEvent } from './entities/sync-event.entity';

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
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
