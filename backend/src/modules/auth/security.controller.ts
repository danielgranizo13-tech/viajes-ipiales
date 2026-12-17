import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import { AuthService } from "./auth.service";
import {
  adminResetTotpSchema,
  changePasswordSchema,
  codeSchema,
  disableTotpSchema,
  passwordSchema,
  recoveryIssueSchema,
  recoveryRequestSchema,
  recoveryResetSchema,
  totpLoginSchema,
} from "./dto/security.dto";
const ip = (req: Request) => req.ip || req.socket.remoteAddress || "local";

@Controller("auth")
export class SecurityController {
  constructor(@Inject(AuthService) private readonly service: AuthService) {}
  @Public()
  @Post("login/totp")
  @HttpCode(200)
  loginTotp(@Body() body: unknown, @Req() req: Request) {
    const input = parse(totpLoginSchema, body);
    return this.service.loginTotp(input.challengeToken, input.code, ip(req));
  }
  @Get("security") security(@CurrentUser() user: User, @Req() req: Request) {
    return this.service.securityStatus(
      user,
      req.headers.authorization!.slice(7),
    );
  }
  @Delete("sessions/:id") revokeSession(
    @CurrentUser() user: User,
    @Param("id") id: string,
  ) {
    return this.service.revokeSession(user, id);
  }
  @Post("password") @HttpCode(200) password(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.service.changePassword(user, parse(changePasswordSchema, body));
  }
  @Post("totp/setup") setup(@CurrentUser() user: User, @Body() body: unknown) {
    return this.service.setupTotp(user, parse(passwordSchema, body).password);
  }
  @Post("totp/confirm") @HttpCode(200) confirm(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.service.confirmTotp(user, parse(codeSchema, body).code);
  }
  @Delete("totp/setup") cancel(@CurrentUser() user: User) {
    return this.service.cancelTotpSetup(user);
  }
  @Post("totp/disable") @HttpCode(200) disable(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    const input = parse(disableTotpSchema, body);
    return this.service.disableTotp(user, input.password, input.code);
  }
  @Public() @Post("recovery/request") @HttpCode(200) requestRecovery(
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.service.requestRecovery(
      parse(recoveryRequestSchema, body).email,
      ip(req),
    );
  }
  @Public() @Post("recovery/reset") @HttpCode(200) reset(
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const input = parse(recoveryResetSchema, body);
    return this.service.resetPassword(input.token, input.newPassword, ip(req));
  }
}

@Controller("users")
export class RecoveryController {
  constructor(@Inject(AuthService) private readonly service: AuthService) {}
  @Permiso("usuarios:editar") @Post(":id/recovery") recovery(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.issueRecovery(
      user,
      id,
      parse(recoveryIssueSchema, body).motivo,
    );
  }
  @Permiso("usuarios:editar") @Post(":id/totp/reset") resetTotp(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.adminResetTotp(
      user,
      id,
      parse(adminResetTotpSchema, body),
    );
  }
}
