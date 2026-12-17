import { Controller, Get, Inject } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../domain/types";
import { AuditoriaService } from "./auditoria.service";
import { Permiso } from "../../common/decorators/permiso.decorator";
@Controller("audit")
export class AuditoriaController {
  constructor(
    @Inject(AuditoriaService) private readonly service: AuditoriaService,
  ) {}
  @Permiso("auditoria:leer") @Get() list(@CurrentUser() user: User) {
    return this.service.list(user);
  }
}
