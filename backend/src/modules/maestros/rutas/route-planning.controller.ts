import { Body, Controller, Get, Inject, Param, Patch, Post, Put } from "@nestjs/common";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { Permiso } from "../../../common/decorators/permiso.decorator";
import { parse } from "../../../common/pipes/validation.pipe";
import type { User } from "../../../domain/types";
import { RoutePlanningService, requirementSchema, tariffSchema, tariffUpdateSchema } from "./route-planning.service";

@Controller()
export class RoutePlanningController {
  constructor(@Inject(RoutePlanningService) private readonly service: RoutePlanningService) {}
  @Permiso("contabilidad:leer") @Get("routes/tariffs") tariffs(@CurrentUser() user: User) { return this.service.tariffs(user); }
  @Permiso("contabilidad:leer") @Get("routes/tariff-options") tariffOptions(@CurrentUser() user: User) { return this.service.tariffOptions(user); }
  @Permiso("contabilidad:editar") @Post("routes/tariffs") create(@CurrentUser() user: User, @Body() body: unknown) { return this.service.createTariff(user, parse(tariffSchema, body)); }
  @Permiso("contabilidad:editar") @Patch("routes/tariffs/:id") update(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) { return this.service.updateTariff(user, id, parse(tariffUpdateSchema, body)); }
  @Permiso("rutas:leer") @Get("routes/:id/requirements") requirements(@CurrentUser() user: User, @Param("id") id: string) { return this.service.requirements(user, id); }
  @Permiso("rutas:editar") @Put("routes/:id/requirements") setRequirements(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) { return this.service.setRequirements(user, id, parse(requirementSchema, body)); }
}
