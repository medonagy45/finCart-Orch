import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';

@Processor('shopify-outbound', {
  limiter: {
    max: 2,
    duration: 1000,
  },
})
export class ShopifyProcessor extends WorkerHost {
  private readonly logger = new Logger(ShopifyProcessor.name);

  async process(job: Job<any, any, string>): Promise<any> {
    const { shopifyOrderId, status } = job.data;
    
    // Simulate API latency
    await new Promise(resolve => setTimeout(resolve, 100));

    this.logger.log(`MOCK API CALL: Updating Shopify Order ${shopifyOrderId} to ${status}`);
    
    return { updated: true, shopifyOrderId, status };
  }
}