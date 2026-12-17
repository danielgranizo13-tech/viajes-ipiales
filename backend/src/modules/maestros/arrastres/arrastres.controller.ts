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
import { ArrastresService } from "./arrastres.service";
import { trailerSchema, updateTrailerSchema } from "./arrastres.dto";
@Controller("trailers")
export class ArrastresController {
  constructor(
    @Inject(ArrastresService) private readonly service: ArrastresService,
  ) {}
  @Permiso("arrastres:leer") @Get() list(@CurrentUser() user: User) {
    return this.service.list(user);
  }
  @Permiso("arrastres:crear") @Post() create(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.service.create(user, parse(trailerSchema, body));
  }
  @Permiso("arrastres:editar") @Patch(":id") update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(user, id, parse(updateTrailerSchema, body));
  }
}
