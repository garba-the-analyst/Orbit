import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Document } from './document.entity';
import { AdminDocumentsController, DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { STORAGE, storageFactory } from './storage.provider';
import { FilesController } from './files.controller';
import { StoredFile } from './stored-file.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Upload } from './upload.entity';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';

@Module({
  imports: [TypeOrmModule.forFeature([Upload, Document, StoredFile])],
  controllers: [FilesController, UploadsController, DocumentsController, AdminDocumentsController],
  providers: [UploadsService, DocumentsService, { provide: STORAGE, useFactory: storageFactory, inject: [getRepositoryToken(StoredFile)] }],
  exports: [UploadsService, DocumentsService],
})
export class UploadsModule {}
