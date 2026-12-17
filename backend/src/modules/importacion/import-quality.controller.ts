import { Body, Controller, Get, Inject, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import { ImportQualityService, aliasSchema, aliasUpdateSchema } from "./import-quality.service";

@Controller("import")
export class ImportQualityController {
  constructor(@Inject(ImportQualityService) private readonly service: ImportQualityService) {}
  @Permiso("importacion:ejecutar") @Get("aliases") aliases(@CurrentUser() user: User) { return this.service.aliases(user); }
  @Permiso("importacion:ejecutar") @Post("aliases") create(@CurrentUser() user: User, @Body() body: unknown) { return this.service.createAlias(user, parse(aliasSchema, body)); }
  @Permiso("importacion:ejecutar") @Patch("aliases/:id") update(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) { return this.service.updateAlias(user, id, parse(aliasUpdateSchema, body)); }
  @Permiso("importacion:ejecutar") @Get(":id/quality") quality(@CurrentUser() user: User, @Param("id") id: string) { return this.service.quality(user, id); }
}
