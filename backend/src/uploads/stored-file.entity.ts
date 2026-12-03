import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * A file kept inside the database (STORAGE_DRIVER=db). Free hosts wipe the local disk on every restart or deploy, so
 * pictures saved there vanish. The database survives, so files live there instead: no extra service or account needed.
 * `area` keeps private documents (ID, licences) apart from public pictures: only 'public' rows are ever served by URL.
 */
@Entity('stored_files')
export class StoredFile {
  /** Relative key such as "product/<uuid>.webp". */
  @PrimaryColumn({ type: 'varchar', length: 200 })
  key: string;

  @PrimaryColumn({ type: 'varchar', length: 8 })
  area: 'public' | 'private';

  @Column({ type: 'varchar', length: 100 })
  contentType: string;

  @Column({ type: process.env.DB_TYPE === 'postgres' ? 'bytea' : 'blob' })
  data: Buffer;

  @CreateDateColumn()
  createdAt: Date;
}
