import { Body, Controller, Get, Inject, Param, Put } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import { OperationDetailService, operationDetailSchema } from "./operation-detail.service";

@Controller("accounting/trips/:id/operation")
export class OperationDetailController {
  constructor(@Inject(OperationDetailService) private readonly service: OperationDetailService) {}
  @Permiso("contabilidad:leer") @Get() get(@CurrentUser() user: User, @Param("id") id: string) { return this.service.get(user, id); }
  @Permiso("contabilidad:editar") @Put() save(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) { return this.service.save(user, id, parse(operationDetailSchema, body)); }
}
