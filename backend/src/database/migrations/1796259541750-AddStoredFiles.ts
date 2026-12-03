import { MigrationInterface, QueryRunner } from "typeorm";

export class AddStoredFiles1796259541750 implements MigrationInterface {
    name = 'AddStoredFiles1796259541750'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "stored_files" ("key" character varying(200) NOT NULL, "area" character varying(8) NOT NULL, "contentType" character varying(100) NOT NULL, "data" bytea NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_f57921950222da835a818219e1e" PRIMARY KEY ("key", "area"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "stored_files"`);
    }

}
