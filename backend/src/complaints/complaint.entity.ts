import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../users/user.entity';
import { UUID_TYPE, DATETIME } from '../database/column-types';

/** Customer complaint submitted through the app. Admins review and resolve these. */
@Entity('complaints')
export class Complaint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  /** Who filed the complaint. */
  @Index('IDX_complaints_userId')
  @Column({ type: UUID_TYPE })
  userId: string;

  /** Foreign key to the filer (matches FK_complaints_userId in the migration). Not loaded unless asked for. */
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_complaints_userId' })
  user?: User;

  /** What the complaint is about. */
  @Column({ type: 'varchar', length: 50 })
  category: 'ORDER' | 'DELIVERY' | 'RIDER' | 'MERCHANT' | 'PAYMENT' | 'APP' | 'OTHER';

  /** Short subject line. */
  @Column({ type: 'varchar', length: 200 })
  subject: string;

  /** Full complaint details. */
  @Column({ type: 'text' })
  message: string;

  /** Current status of the complaint. */
  @Column({ type: 'varchar', length: 20, default: 'OPEN' })
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';

  /** Admin response (filled when resolved/rejected). */
  @Column({ type: 'text', nullable: true })
  adminResponse: string | null;

  /** Which admin handled it. */
  @Column({ type: UUID_TYPE, nullable: true })
  handledById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'handledById', foreignKeyConstraintName: 'FK_complaints_handledById' })
  handledBy?: User | null;

  @Column({ type: DATETIME, nullable: true })
  resolvedAt: Date | null;
}
