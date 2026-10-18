import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.guards';

/** Staff cannot impersonate a learner; use a separately authorized STUDENT identity. */
@Injectable()
export class LearnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (
      context.switchToHttp().getRequest<AuthenticatedRequest>().identity
        ?.role !== 'STUDENT'
    )
      throw new ForbiddenException();
    return true;
  }
}
