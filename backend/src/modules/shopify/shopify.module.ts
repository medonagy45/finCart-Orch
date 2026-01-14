import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ShopifyService } from './shopify.service';
import { ShopifyProcessor } from './shopify.processor';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'shopify-outbound',
    }),
  ],
  providers: [ShopifyService, ShopifyProcessor],
  exports: [ShopifyService],
})
export class ShopifyModule {}