import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
} from "@nestjs/common";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import { User } from "../../domain/types";
import { ViajesService } from "./viajes.service";
import { tripSchema } from "./dto/create-viaje.dto";
import { estimateSchema } from "./dto/update-estimate.dto";
import { cancelTripSchema, reassignTripSchema } from "./dto/manage-viaje.dto";
@Controller()
export class ViajesController {
  constructor(
    @Inject(ViajesService) private readonly operations: ViajesService,
  ) {}
  @Permiso("viajes:leer") @Get("trips") list(@CurrentUser() user: User) {
    return this.operations.list(user);
  }
  @Permiso("viajes:leer") @Get("turn-requests") listTurnRequests(@CurrentUser() user: User) {
    return this.operations.listTurnRequests(user);
  }
  @Permiso("viajes:leer") @HttpCode(200) @Post("turn-requests/:id/call") callTurnRequest(
    @CurrentUser() user: User,
    @Param("id") id: string,
  ) {
    return this.operations.callTurnRequest(user, id);
  }
  @Permiso("viajes:cancelar") @Post("trips/:id/cancel") cancel(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.cancel(user, id, parse(cancelTripSchema, body));
  }
  @Permiso("viajes:reasignar") @Post("trips/:id/reassign") reassign(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.reassign(user, id, parse(reassignTripSchema, body));
  }
  @Permiso("viajes:crear") @Post("trips") createTrip(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.operations.createTrip(user, parse(tripSchema, body));
  }
  @Permiso("viajes:estimacion") @Patch("trips/:id/estimate") estimate(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.estimate(user, id, parse(estimateSchema, body));
  }
}
