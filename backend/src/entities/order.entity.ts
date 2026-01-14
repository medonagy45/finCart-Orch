import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany, Index } from 'typeorm';
import { OrderLineItem } from './order-line-item.entity';
import { SyncEvent } from './sync-event.entity';

export enum OrderStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  FULFILLED = 'FULFILLED',
  CANCELLED = 'CANCELLED',
  CONFLICT = 'CONFLICT',
}

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'shopify_id', unique: true })
  shopifyId: string;

  @Index()
  @Column({ name: 'fincart_id', nullable: true })
  fincartId: string;

  @Column({ name: 'shopify_order_number' })
  shopifyOrderNumber: string;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.PENDING,
  })
  status: OrderStatus;

  @Column({ type: 'jsonb', name: 'raw_shopify_payload', nullable: true })
  rawShopifyPayload: any;

  @Column({ type: 'timestamp', name: 'shopify_updated_at', nullable: true })
  shopifyUpdatedAt: Date;

  @Column({ type: 'timestamp', name: 'last_synced_at', nullable: true })
  lastSyncedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => OrderLineItem, (lineItem) => lineItem.order, { cascade: true })
  lineItems: OrderLineItem[];

  @OneToMany(() => SyncEvent, (syncEvent) => syncEvent.order)
  syncEvents: SyncEvent[];
}