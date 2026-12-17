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
import { VehiculosService } from "./vehiculos.service";
import { pairVehicleDriverSchema, vehicleDriverSchema, vehicleSchema, updateVehicleSchema } from "./dto/create-vehiculo.dto";
@Controller()
export class VehiculosController {
  constructor(
    @Inject(VehiculosService) private readonly operations: VehiculosService,
  ) {}
  @Permiso("vehiculos:leer") @Get("vehicles") list(@CurrentUser() user: User) {
    return this.operations.list(user);
  }
  @Permiso("vehiculos:editar") @Patch("vehicles/:id") update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.update(user, id, parse(updateVehicleSchema, body));
  }
  @Permiso("flota:pareja") @Patch("vehicles/:id/driver") pairDriver(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.pairDriver(user, id, parse(pairVehicleDriverSchema, body));
  }
  @Permiso("vehiculos:crear", "conductores:crear") @Post("vehicles/with-driver") createWithDriver(
    @CurrentUser() user: User, @Body() body: unknown,
  ) {
    return this.operations.createWithDriver(user, parse(vehicleDriverSchema, body));
  }
  @Permiso("vehiculos:crear") @Post("vehicles") vehicle(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.operations.createVehicle(user, parse(vehicleSchema, body));
  }
}
