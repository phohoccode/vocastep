import { Controller, Get, Header, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminIdDto } from '../admin/admin.dto';
import { MediaService } from './media.service';

@ApiTags('Media delivery')
@Controller('media-assets')
export class PublicMediaController {
  constructor(private readonly service: MediaService) {}
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({
    summary:
      'Deliver only currently APPROVED managed media without exposing the private bucket origin.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Verified image/audio bytes, no-store. No bucket URL or credentials.',
  })
  async download(@Param() params: AdminIdDto, @Res() response: Response) {
    const object = await this.service.publicDownload(params.id);
    response.type(object.mimeType).send(object.data);
  }
}
