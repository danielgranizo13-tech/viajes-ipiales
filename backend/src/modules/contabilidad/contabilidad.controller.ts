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
import { ContabilidadService } from "./contabilidad.service";
import { accountingSchema } from "./dto/update-contabilidad.dto";
import { noteSchema } from "./dto/reopen-contabilidad.dto";
@Controller()
export class ContabilidadController {
  constructor(
    @Inject(ContabilidadService)
    private readonly operations: ContabilidadService,
  ) {}
  @Permiso("contabilidad:leer") @Get("accounting/trips") list(
    @CurrentUser() user: User,
  ) {
    return this.operations.list(user);
  }
  @Permiso("contabilidad:editar") @Patch("trips/:id/accounting") accounting(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.accounting(user, id, parse(accountingSchema, body));
  }
  @Permiso("contabilidad:reabrir") @Post("trips/:id/reopen-accounting") reopen(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.operations.reopenAccounting(
      user,
      id,
      parse(noteSchema, body).note,
    );
  }
}
