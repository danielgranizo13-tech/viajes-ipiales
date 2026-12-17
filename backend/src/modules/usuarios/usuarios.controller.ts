import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
} from "@nestjs/common";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import { User } from "../../domain/types";
import { UsuariosService } from "./usuarios.service";
import { userSchema } from "./dto/create-usuario.dto";
import { userUpdateSchema } from "./dto/update-usuario.dto";
@Controller()
export class UsuariosController {
  constructor(
    @Inject(UsuariosService) private readonly operations: UsuariosService,
  ) {}
  @Permiso("usuarios:leer") @Get("users") list(@CurrentUser() user: User) {
    return this.operations.list(user);
  }
  @Permiso("usuarios:crear") @Post("users") createUser(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.operations.createUser(user, parse(userSchema, body));
  }
  @Permiso("usuarios:editar") @Patch("users/:id") updateUser(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.updateUser(user, id, parse(userUpdateSchema, body));
  }
}
