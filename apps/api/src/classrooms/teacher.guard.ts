import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.guards';

@Injectable()
export class TeacherGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (
      context.switchToHttp().getRequest<AuthenticatedRequest>().identity
        ?.role !== 'TEACHER'
    )
      throw new ForbiddenException();
    return true;
  }
}
