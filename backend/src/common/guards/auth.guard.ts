import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { Permiso, User } from "../../domain/types";
import { AuthService } from "../../modules/auth/auth.service";
import { PUBLIC_KEY } from "../decorators/public.decorator";
import { PERMISOS_KEY } from "../decorators/permiso.decorator";
import { requirePermission } from "../permissions/permissions.service";

export type AuthRequest = Request & { user: User };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets))
      return true;
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : undefined;
    request.user = await this.auth.authenticate(token);
    const permissions = this.reflector.getAllAndOverride<Permiso[]>(
      PERMISOS_KEY,
      targets,
    );
    for (const permission of permissions || [])
      requirePermission(request.user, permission);
    return true;
  }
}
