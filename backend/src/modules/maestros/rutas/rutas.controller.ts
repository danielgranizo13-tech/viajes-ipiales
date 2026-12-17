import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
} from "@nestjs/common";

import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { Permiso } from "../../../common/decorators/permiso.decorator";
import { parse } from "../../../common/pipes/validation.pipe";
import { User } from "../../../domain/types";
import { RutasService } from "./rutas.service";
import { routeSchema, updateRouteSchema } from "./dto/create-ruta.dto";
@Controller()
export class RutasController {
  constructor(
    @Inject(RutasService) private readonly operations: RutasService,
  ) {}
  @Permiso("rutas:leer") @Get("routes") list(@CurrentUser() user: User) {
    return this.operations.list(user);
  }
  @Permiso("rutas:editar") @Patch("routes/:id") update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.update(user, id, parse(updateRouteSchema, body));
  }
  @Permiso("rutas:crear") @Post("routes") route(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.operations.createRoute(user, parse(routeSchema, body));
  }
}
