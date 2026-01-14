import { Entity, PrimaryColumn, CreateDateColumn } from 'typeorm';

@Entity('idempotency_log')
export class IdempotencyLog {
  @PrimaryColumn()
  key: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}