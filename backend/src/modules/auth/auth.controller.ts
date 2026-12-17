import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
} from "@nestjs/common";
import { Request } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { SchemaValidationPipe } from "../../common/pipes/validation.pipe";
import { User } from "../../domain/types";
import { AuthService } from "./auth.service";
import { LoginDto, loginSchema } from "./dto/login.dto";

@Controller("auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}
  @Public()
  @Post("login")
  @HttpCode(200)
  login(
    @Body(new SchemaValidationPipe(loginSchema)) input: LoginDto,
    @Req() req: Request,
  ) {
    return this.auth.login(
      input.email,
      input.password,
      req.ip || req.socket.remoteAddress || "local",
    );
  }
  @Get("me") me(@CurrentUser() user: User) {
    return user;
  }
  @Post("logout") @HttpCode(204) logout(@Req() req: Request) {
    return this.auth.logout(req.headers.authorization!.slice(7));
  }
}
