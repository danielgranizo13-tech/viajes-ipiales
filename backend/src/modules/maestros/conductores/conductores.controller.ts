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
import { ConductoresService } from "./conductores.service";
import { driverSchema, updateDriverSchema } from "./dto/create-conductor.dto";
@Controller()
export class ConductoresController {
  constructor(
    @Inject(ConductoresService) private readonly operations: ConductoresService,
  ) {}
  @Permiso("conductores:leer") @Get("drivers") list(@CurrentUser() user: User) {
    return this.operations.list(user);
  }
  @Permiso("conductores:editar") @Patch("drivers/:id") update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.update(user, id, parse(updateDriverSchema, body));
  }
  @Permiso("conductores:crear") @Post("drivers") driver(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.operations.createDriver(user, parse(driverSchema, body));
  }
}
