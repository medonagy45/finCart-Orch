import { Controller, Post, Body, HttpCode, HttpStatus, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { IdempotencyLog } from '../../entities/idempotency-log.entity';
import * as crypto from 'crypto';

@Controller('webhooks/shopify')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(
    @InjectRepository(IdempotencyLog)
    private readonly idempotencyRepository: Repository<IdempotencyLog>,
    @InjectQueue('shopify-sync') private readonly syncQueue: Queue,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async handleShopifyWebhook(@Body() payload: any) {
    // 1. Calculate Idempotency Key
    // Try to use id and updated_at if available, otherwise hash the payload
    let key: string;
    if (payload.id && payload.updated_at) {
      key = `shopify_order_${payload.id}_${payload.updated_at}`;
    } else {
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify(payload))
        .digest('hex');
      key = `shopify_payload_${hash}`;
    }

    this.logger.log(`Received webhook with key: ${key}`);

    // 2. Idempotency Check & Persistence
    try {
      // We rely on the database unique constraint for atomic check-and-set
      await this.idempotencyRepository.insert({ key });
    } catch (error) {
      if (error.code === '23505') { // Postgres unique_violation code
        this.logger.log(`Duplicate webhook event ignored: ${key}`);
        return { message: 'Ignored duplicate event' };
      }
      throw error;
    }

    // 3. Enqueue
    try {
      await this.syncQueue.add('sync-job', payload, {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
      });
      this.logger.log(`Enqueued job for key: ${key}`);
    } catch (error) {
      // Compensating action: remove the idempotency key if queuing fails
      // so that the webhook can be retried by Shopify
      this.logger.error(`Failed to enqueue job for key ${key}, reverting idempotency log.`, error);
      await this.idempotencyRepository.delete({ key });
      throw error;
    }

    return { message: 'Accepted' };
  }
}