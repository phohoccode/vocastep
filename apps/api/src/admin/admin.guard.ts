import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.guards';

/** Runs after AccessTokenGuard, whose DB identity ignores JWT/body role claims. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const identity = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>().identity;
    if (identity?.role !== 'ADMIN') throw new ForbiddenException();
    return true;
  }
}
