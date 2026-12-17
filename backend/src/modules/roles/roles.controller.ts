import { Body, Controller, Get, Inject, Param, Put } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { SchemaValidationPipe } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import { RolesService } from "./roles.service";
import {
  updatePermisosSchema,
  type UpdatePermisosDto,
} from "./dto/update-permisos.dto";
@Controller("roles")
export class RolesController {
  constructor(@Inject(RolesService) private readonly service: RolesService) {}
  @Permiso("roles:leer") @Get() list(@CurrentUser() user: User) {
    return this.service.list(user);
  }
  @Permiso("roles:leer") @Get(":id/permisos") get(
    @CurrentUser() user: User,
    @Param("id") id: string,
  ) {
    return this.service.get(user, id);
  }
  @Permiso("roles:editar") @Put(":id/permisos") update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body(new SchemaValidationPipe(updatePermisosSchema))
    input: UpdatePermisosDto,
  ) {
    return this.service.update(user, id, input);
  }
}
