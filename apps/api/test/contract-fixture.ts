import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Param,
  Post,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsString, MinLength } from 'class-validator';
import {
  ResponseMessage,
  ResponsePayload,
} from '../src/common/http/api-response';

class ContractInput {
  @IsString()
  @MinLength(2, { message: 'This custom message must not echo $value' })
  label!: string;

  @Type(() => Number)
  @IsInt()
  count!: number;
}

/** Registered only by HTTP tests. Never imported by the production AppModule. */
@ApiExcludeController()
@Controller('_contract-test')
export class ContractFixtureController {
  @Post()
  @ResponseMessage('Fixture accepted')
  accept(@Body() input: ContractInput): ContractInput {
    return input;
  }

  @Get('meta')
  metadata() {
    return new ResponsePayload([], { page: 1, total: 0 });
  }

  @Get('empty')
  @HttpCode(204)
  empty() {
    return { ignored: true };
  }

  @Get('http/:status')
  httpError(@Param('status') status: string): never {
    throw new HttpException(
      'SELECT passwordHash FROM users; token=do-not-expose',
      Number(status),
    );
  }

  @Get('crash')
  crash(): never {
    throw new Error(
      'SELECT passwordHash FROM users; token=do-not-expose mysql://private-host',
    );
  }

  @Get('untrusted-status/:kind')
  untrustedStatus(@Param('kind') kind: string): never {
    throw Object.assign(new Error('private-error-do-not-echo'), {
      name: kind === 'name' ? 'PayloadTooLargeError' : 'Error',
      status: 413,
      type: kind === 'name' ? 'unrelated.provider.error' : 'entity.too.large',
    });
  }
}
