import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import {
  DocumentosService,
  documentQuerySchema,
  documentSchema,
  documentUpdateSchema,
} from "./documentos.service";
@Controller("documents")
export class DocumentosController {
  constructor(
    @Inject(DocumentosService) private readonly service: DocumentosService,
  ) {}
  @Permiso("documentos:leer") @Get() list(
    @CurrentUser() user: User,
    @Query() query: unknown,
  ) {
    return this.service.list(user, parse(documentQuerySchema, query));
  }
  @Permiso("documentos:crear")
  @Post()
  @UseInterceptors(
    FileInterceptor("file", {
      limits: {
        files: 1,
        fileSize: 8 * 1024 * 1024,
        fields: 4,
        fieldSize: 2000,
      },
    }),
  )
  create(
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: unknown,
  ) {
    return this.service.create(user, file, parse(documentSchema, body));
  }
  @Permiso("documentos:editar") @Patch(":id") update(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(user, id, parse(documentUpdateSchema, body));
  }
  @Permiso("documentos:descargar") @Get(":id/download") async download(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Res() response: Response,
  ) {
    const result = await this.service.download(user, id);
    response
      .type(result.mimeType)
      .setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(result.name)}`,
      );
    response.send(result.bytes);
  }
}
