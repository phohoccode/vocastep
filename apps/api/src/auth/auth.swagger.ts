import { applyDecorators } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { SuccessEnvelopeDto } from '../common/http/api-schema.dto';
import { requestIdHeader } from '../config/swagger';

export class PublicProfileDto {
  @ApiProperty({
    enum: ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    nullable: true,
  })
  selectedCefrLevel!: string | null;
}
export class PublicUserDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'email' }) email!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ enum: ['STUDENT', 'TEACHER', 'ADMIN'] }) role!: string;
  @ApiPropertyOptional({ type: PublicProfileDto, nullable: true })
  learnerProfile!: PublicProfileDto | null;
}
export class AccessTokenDto {
  @ApiProperty({ type: PublicUserDto }) user!: PublicUserDto;
  @ApiProperty({
    description:
      'Short-lived bearer token. Keep in memory; do not log or persist in browser storage.',
  })
  accessToken!: string;
  @ApiProperty({ enum: ['Bearer'] }) tokenType!: string;
  @ApiProperty({ example: 900 }) expiresIn!: number;
}
export function AuthResponse(status: number, token = false) {
  return applyDecorators(
    ApiExtraModels(
      SuccessEnvelopeDto,
      PublicUserDto,
      PublicProfileDto,
      AccessTokenDto,
    ),
    ApiResponse({
      status,
      description: token
        ? 'Access token and public identity; opaque refresh token only in HttpOnly cookie.'
        : 'Public identity',
      headers: {
        'X-Request-ID': requestIdHeader,
        ...(token
          ? {
              'Set-Cookie': {
                description:
                  'vocastep_refresh; HttpOnly; SameSite=Lax; Path=/api/v1/auth; Max-Age=refresh TTL; Secure in production. No Domain.',
              },
            }
          : {}),
      },
      schema: {
        allOf: [
          { $ref: getSchemaPath(SuccessEnvelopeDto) },
          {
            properties: {
              data: {
                $ref: getSchemaPath(token ? AccessTokenDto : PublicUserDto),
              },
            },
          },
        ],
      },
    }),
  );
}
