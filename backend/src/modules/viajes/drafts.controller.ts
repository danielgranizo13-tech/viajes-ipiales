import { Body, Controller, Get, Inject, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import { DraftsService, draftSchema, draftCancelSchema } from "./drafts.service";

@Controller("trips/drafts")
export class DraftsController {
  constructor(@Inject(DraftsService) private readonly service: DraftsService) {}
  @Permiso("viajes:leer") @Get() list(@CurrentUser() user: User) { return this.service.list(user); }
  @Permiso("viajes:crear") @Post() create(@CurrentUser() user: User, @Body() body: unknown) { return this.service.create(user, parse(draftSchema, body)); }
  @Permiso("viajes:crear") @Patch(":id") update(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) { return this.service.update(user, id, parse(draftSchema, body)); }
  @Permiso("viajes:crear") @Post(":id/cancel") cancel(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) { return this.service.cancel(user, id, parse(draftCancelSchema, body).motivo); }
  @Permiso("viajes:crear") @Post(":id/dispatch") dispatch(@CurrentUser() user: User, @Param("id") id: string) { return this.service.dispatch(user, id); }
}
