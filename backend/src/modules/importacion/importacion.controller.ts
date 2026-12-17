import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import { confirmImportSchema, importOptionsSchema } from "./importacion.types";
import { ImportacionService } from "./importacion.service";

@Controller("import")
export class ImportacionController {
  constructor(
    @Inject(ImportacionService) private readonly service: ImportacionService,
  ) {}
  @Permiso("importacion:ejecutar")
  @Post("preview")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: {
        fileSize: 8 * 1024 * 1024,
        files: 1,
        fields: 1,
        fieldSize: 32000,
      },
    }),
  )
  preview(
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
    @Body("options") raw?: string,
  ) {
    let options: unknown = {};
    try {
      if (raw) options = JSON.parse(raw);
    } catch {
      throw new BadRequestException("options debe contener JSON válido.");
    }
    return this.service.preview(
      user,
      file,
      parse(importOptionsSchema, options),
    );
  }
  @Permiso("importacion:ejecutar") @Post("confirm") confirm(
    @CurrentUser() user: User,
    @Body() body: unknown,
  ) {
    return this.service.confirm(user, parse(confirmImportSchema, body));
  }
  @Permiso("importacion:ejecutar") @Get("history") history(
    @CurrentUser() user: User,
  ) {
    return this.service.history(user);
  }
  @Permiso("importacion:ejecutar") @Get(":id") get(
    @CurrentUser() user: User,
    @Param("id") id: string,
  ) {
    return this.service.get(user, id);
  }
}
