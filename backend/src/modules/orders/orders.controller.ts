import { Controller, Get, Post, Param, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order, OrderStatus } from '../../entities/order.entity';
import { ShopifyService } from '../shopify/shopify.service';

@Controller('orders')
export class OrdersController {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly shopifyService: ShopifyService,
  ) {}

  @Get()
  async getOrders() {
    return this.orderRepository.find({
      relations: ['lineItems'],
      order: { createdAt: 'DESC' },
    });
  }

  @Post(':id/fulfill')
  async fulfillOrder(@Param('id') id: string) {
    const order = await this.orderRepository.findOne({ where: { id } });
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    // Update local status
    order.status = OrderStatus.FULFILLED;
    await this.orderRepository.save(order);

    // Trigger Shopify update
    await this.shopifyService.updateShopifyStatus(order.shopifyId, 'fulfilled');

    return {
      message: 'Order fulfilled and sync triggered',
      orderId: order.id,
      shopifyId: order.shopifyId,
      status: order.status,
    };
  }
}