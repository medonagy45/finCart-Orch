import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersController } from './orders.controller';
import { Order } from '../../entities/order.entity';
import { ShopifyModule } from '../shopify/shopify.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order]),
    ShopifyModule,
  ],
  controllers: [OrdersController],
})
export class OrdersModule {}