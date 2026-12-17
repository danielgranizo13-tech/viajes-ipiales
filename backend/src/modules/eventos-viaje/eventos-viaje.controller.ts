import { Body, Controller, Inject, Param, Post } from "@nestjs/common";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import { User } from "../../domain/types";
import { EventosViajeService } from "./eventos-viaje.service";
import { eventSchema } from "./dto/create-evento.dto";
@Controller()
export class EventosViajeController {
  constructor(
    @Inject(EventosViajeService)
    private readonly operations: EventosViajeService,
  ) {}
  @Permiso("viajes:eventos") @Post("trips/:id/events") event(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.addEvent(user, id, parse(eventSchema, body));
  }
}
