import { Body, Controller, Inject, Param, Post } from "@nestjs/common";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import { User } from "../../domain/types";
import { IncidentesService } from "./incidentes.service";
import { incidentSchema } from "./dto/update-incidente.dto";
@Controller()
export class IncidentesController {
  constructor(
    @Inject(IncidentesService) private readonly operations: IncidentesService,
  ) {}
  @Permiso("viajes:incidentes") @Post("trips/:id/incident") incident(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.incident(user, id, parse(incidentSchema, body));
  }
}
