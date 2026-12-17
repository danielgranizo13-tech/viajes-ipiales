import { BadRequestException, Controller, Get, Inject, Query } from "@nestjs/common";

import { DisponibilidadService } from "./disponibilidad.service";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import type { User } from "../../domain/types";
@Controller()
export class DisponibilidadController {
  constructor(
    @Inject(DisponibilidadService)
    private readonly operations: DisponibilidadService,
  ) {}
  @Permiso("disponibilidad:leer") @Get("availability") availability(
    @CurrentUser() user: User,
  ) {
    return this.operations.availability(user);
  }
  @Permiso("disponibilidad:leer") @Get("availability/agenda") agenda(@CurrentUser() user: User, @Query("horizonDays") raw?: string) {
    const horizonDays = raw === undefined ? 30 : Number(raw);
    if (!Number.isInteger(horizonDays) || horizonDays < 1 || horizonDays > 90) throw new BadRequestException("horizonDays debe estar entre 1 y 90.");
    return this.operations.agenda(user, horizonDays);
  }
}
