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
import { EmpresasService } from "./empresas.service";
import { companySchema, updateCompanySchema } from "./empresas.dto";
@Controller("companies")
export class EmpresasController {
  constructor(
    @Inject(EmpresasService) private readonly service: EmpresasService,
  ) {}
  @Permiso("empresas:leer") @Get() list(@CurrentUser() user: User) {
    return this.service.list(user);
  }
  @Permiso("empresas:crear") @Post() create(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.service.create(user, parse(companySchema, body));
  }
  @Permiso("empresas:editar") @Patch(":id") update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(user, id, parse(updateCompanySchema, body));
  }
}
