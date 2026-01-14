import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Order } from './order.entity';

@Entity('order_line_items')
export class OrderLineItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'shopify_line_item_id' })
  shopifyLineItemId: string;

  @Column()
  sku: string;

  @Column()
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column()
  title: string;

  @ManyToOne(() => Order, (order) => order.lineItems, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;
}