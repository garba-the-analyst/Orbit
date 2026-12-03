import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Repository } from 'typeorm';
import { Public } from '../common/auth.decorators';
import { StoredFile } from './stored-file.entity';

/** Serves pictures kept in the database (STORAGE_DRIVER=db). Only the public area is reachable; documents never are. */
@ApiExcludeController()
@Controller('files')
export class FilesController {
  constructor(@InjectRepository(StoredFile) private readonly files: Repository<StoredFile>) {}

  @Public()
  @Get(':folder/:name')
  async get(@Param('folder') folder: string, @Param('name') name: string, @Res() res: Response) {
    if (!/^[a-z]+$/.test(folder) || !/^[0-9a-f-]{36}(_t)?\.webp$/.test(name)) throw new NotFoundException();
    const file = await this.files.findOne({ where: { key: `${folder}/${name}`, area: 'public' } });
    if (!file) throw new NotFoundException();
    res.set({
      'Content-Type': file.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable', // names are random and never reused
      'Cross-Origin-Resource-Policy': 'cross-origin', // the app is served from another origin
    });
    res.send(file.data);
  }
}
