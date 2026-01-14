import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Order } from './order.entity';

export enum SyncEventSource {
  SHOPIFY = 'SHOPIFY',
  FINCART = 'FINCART',
}

export enum SyncEventStatus {
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
  IGNORED = 'IGNORED',
}

@Entity('sync_events')
export class SyncEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'order_id', nullable: true })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.syncEvents, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({
    type: 'enum',
    enum: SyncEventSource,
  })
  source: SyncEventSource;

  @Column({ name: 'event_type' })
  eventType: string;

  @Column({
    type: 'enum',
    enum: SyncEventStatus,
  })
  status: SyncEventStatus;

  @Column({ name: 'error_message', nullable: true })
  errorMessage: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}