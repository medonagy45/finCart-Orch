import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Order, OrderStatus } from '../../entities/order.entity';
import { Repository, DataSource } from 'typeorm';
import { OrderLineItem } from '../../entities/order-line-item.entity';
import { EventsService } from '../events/events.service';

@Processor('shopify-sync')
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly dataSource: DataSource,
    private readonly eventsService: EventsService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const payload = job.data;
    const shopifyId = payload.id?.toString();
    const orderNumber = payload.order_number?.toString();
    const shopifyUpdatedAt = new Date(payload.updated_at);
    
    if (!shopifyId || !orderNumber) {
      this.logger.warn(`Invalid webhook payload: Missing ID or Order Number. Job ID: ${job.id}`);
      return;
    }

    this.logger.log(`Processing webhook for Shopify Order ${orderNumber} (${shopifyId})...`);

    // Concurrency Check: Ignore stale events
    const existingOrder = await this.orderRepository.findOne({ where: { shopifyId } });
    if (existingOrder && existingOrder.shopifyUpdatedAt >= shopifyUpdatedAt) {
        this.logger.log(`Skipping stale event for Order ${orderNumber}. Existing: ${existingOrder.shopifyUpdatedAt}, New: ${shopifyUpdatedAt}`);
        return;
    }

    // Map Shopify status to OrderStatus
    let status = OrderStatus.PENDING;
    if (payload.financial_status === 'paid') {
      status = OrderStatus.PAID;
    }
    if (payload.fulfillment_status === 'fulfilled') {
      status = OrderStatus.FULFILLED;
    }
    if (payload.cancelled_at) {
        status = OrderStatus.CANCELLED;
    }


    await this.dataSource.transaction(async (manager) => {
        // Upsert Order
        let order = existingOrder;
        if (!order) {
            order = new Order();
            order.shopifyId = shopifyId;
        }

        order.shopifyOrderNumber = orderNumber;
        order.status = status;
        order.shopifyUpdatedAt = shopifyUpdatedAt;
        order.rawShopifyPayload = payload;
        order.lastSyncedAt = new Date(); // Internal sync timestamp

        const savedOrder = await manager.save(Order, order);

        // Handle Line Items (Full replace strategy for simplicity and correctness)
        // First, delete existing line items if updating
        if (existingOrder) {
            await manager.delete(OrderLineItem, { order: { id: savedOrder.id } });
        }

        if (payload.line_items && Array.isArray(payload.line_items)) {
            const lineItems = payload.line_items.map(item => {
                const lineItem = new OrderLineItem();
                lineItem.shopifyLineItemId = item.id.toString();
                lineItem.sku = item.sku || 'N/A';
                lineItem.quantity = item.quantity;
                lineItem.price = item.price;
                lineItem.title = item.title;
                lineItem.order = savedOrder;
                return lineItem;
            });
            await manager.save(OrderLineItem, lineItems);
        }
    });

    this.logger.log(`Successfully synced Shopify Order ${orderNumber}.`);
    return { processed: true, orderNumber };
  }
}