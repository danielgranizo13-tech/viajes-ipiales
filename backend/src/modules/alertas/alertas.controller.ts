import { Controller, Get, Inject } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import type { User } from "../../domain/types";
import { AlertasService } from "./alertas.service";
@Controller("alerts")
export class AlertasController {
  constructor(
    @Inject(AlertasService) private readonly service: AlertasService,
  ) {}
  @Permiso("alertas:leer") @Get() list(@CurrentUser() user: User) {
    return this.service.list(user);
  }
}
