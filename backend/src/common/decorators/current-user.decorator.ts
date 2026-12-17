import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { AuthRequest } from "../guards/auth.guard";

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthRequest>().user,
);
