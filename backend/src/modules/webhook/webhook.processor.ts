import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';

@Processor('shopify-sync')
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.log(`Processing webhook for order ${job.data.id || 'unknown'}...`);
    // Actual sync logic will be added here later
    return {};
  }
}