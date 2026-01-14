import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class ShopifyService {
  private readonly logger = new Logger(ShopifyService.name);

  constructor(@InjectQueue('shopify-outbound') private readonly shopifyQueue: Queue) {}

  async updateShopifyStatus(shopifyOrderId: string, status: string): Promise<void> {
    this.logger.log(`Queueing Shopify update for Order ${shopifyOrderId} to status ${status}`);
    await this.shopifyQueue.add(
      'update-status',
      {
        shopifyOrderId,
        status,
      },
      {
        removeOnComplete: true,
      },
    );
  }
}