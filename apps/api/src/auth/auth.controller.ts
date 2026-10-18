import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard, SkipThrottle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { Environment } from '../config/environment';
import { ResponseMessage } from '../common/http/api-response';
import { ErrorEnvelopeDto } from '../common/http/api-schema.dto';
import { AuthService } from './auth.service';
import { RegisterDto, LoginDto } from './auth.dto';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from './auth.guards';
import {
  readRefreshCookie,
  setRefreshCookie,
  clearRefreshCookie,
} from './auth.cookies';
import type { Identity } from './auth.repository';
import { AuthResponse } from './auth.swagger';

@ApiTags('Authentication')
@ApiHeader({
  name: 'Origin',
  required: false,
  description:
    'Required on every auth POST, including non-browser clients; must equal WEB_ORIGIN. Cross-site Fetch Metadata is rejected.',
})
@ApiResponse({
  status: 429,
  type: ErrorEnvelopeDto,
  description:
    'Configured per-IP/per-route authentication rate limit exceeded.',
})
@ApiResponse({
  status: 503,
  type: ErrorEnvelopeDto,
  description: 'Authentication is disabled or persistence unavailable.',
})
@UseGuards(AuthEnabledGuard, AuthOriginGuard, ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  @Post('register')
  @ResponseMessage('Account created')
  @ApiOperation({
    summary:
      'Create a STUDENT account and learner profile; registration does not sign in.',
  })
  @AuthResponse(201)
  register(
    @Body() body: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(200)
  @ResponseMessage('Signed in')
  @AuthResponse(200, true)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    const { refreshToken, ...result } = await this.auth.login(body);
    setRefreshCookie(response, refreshToken, this.configValues());
    return result;
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiCookieAuth('refreshCookie')
  @ResponseMessage('Session refreshed')
  @AuthResponse(200, true)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    try {
      const { refreshToken, ...result } = await this.auth.refresh(
        readRefreshCookie(req),
      );
      setRefreshCookie(response, refreshToken, this.configValues());
      return result;
    } catch (error) {
      clearRefreshCookie(response, this.configValues());
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @ApiCookieAuth('refreshCookie')
  @ApiOperation({
    summary:
      'Revoke current rotation family and clear cookie. Idempotent with missing, malformed or already revoked cookie; no JSON body.',
  })
  @ApiResponse({
    status: 204,
    description: 'Cookie cleared; no response body.',
    headers: {
      'Set-Cookie': {
        description:
          'Expired vocastep_refresh cookie, same Path/SameSite/Secure/HttpOnly flags.',
      },
    },
  })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    response.setHeader('Cache-Control', 'no-store');
    clearRefreshCookie(response, this.configValues());
    await this.auth.logout(readRefreshCookie(req));
  }

  @Get('me')
  @SkipThrottle()
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth('accessToken')
  @AuthResponse(200)
  me(
    @CurrentUser() user: Identity,
    @Res({ passthrough: true }) response: Response,
  ): Identity {
    response.setHeader('Cache-Control', 'no-store');
    return user;
  }

  private configValues(): Environment {
    return {
      NODE_ENV: this.config.get('NODE_ENV', { infer: true }),
      PORT: this.config.get('PORT', { infer: true }),
      WEB_ORIGIN: this.config.get('WEB_ORIGIN', { infer: true }),
      SWAGGER_ENABLED: this.config.get('SWAGGER_ENABLED', { infer: true }),
      AUTH: this.auth.settings(),
    };
  }
}
