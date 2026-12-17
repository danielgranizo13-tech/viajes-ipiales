import { Controller, Get, Inject, Query, Res } from "@nestjs/common";
import { parse } from "../../common/pipes/validation.pipe";
import { z } from "zod";
import { carrierCountrySchema } from "./route-report.service";
import { reportFilterSchema } from "./reportes.filters";
import { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";

import { User } from "../../domain/types";
import { ReportesService } from "./reportes.service";
@Controller()
export class ReportesController {
  constructor(
    @Inject(ReportesService) private readonly operations: ReportesService,
  ) {}
  @Permiso("reportes:leer") @Get("reports") list(
    @CurrentUser() user: User,
    @Query() query: unknown,
  ) {
    return this.operations.list(user, parse(reportFilterSchema, query));
  }
  @Permiso("reportes:resumen") @Get("reports/summary") summary(
    @CurrentUser() user: User,
    @Query() query: unknown,
  ) {
    return this.operations.summary(user, parse(reportFilterSchema, query));
  }
  @Permiso("reportes:exportar") @Get("reports/export") async report(
    @CurrentUser() user: User,
    @Query() query: unknown,
    @Res() res: Response,
  ) {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="viajes.csv"');
    res.send(
      await this.operations.exportReport(
        user,
        parse(reportFilterSchema, query),
      ),
    );
  }
  @Permiso("reportes:exportar") @Get("reports/excel") async excel(
    @CurrentUser() user: User,
    @Query() query: unknown,
    @Res() response: Response,
  ) {
    const data = await this.operations.excel(user, parse(reportFilterSchema, query));
    response
      .type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .setHeader("Content-Disposition", 'attachment; filename="transporteops-viajes.xlsx"');
    response.send(data);
  }
  @Permiso("reportes:exportar") @Get("reports/accounting/excel") async accountingExcel(
    @CurrentUser() user: User, @Query() query: unknown, @Res() response: Response,
  ) {
    const { country } = parse(z.object({ country: carrierCountrySchema.optional() }).strict(), query);
    const data = await this.operations.excel(user, { country, status: "todos" }, true);
    response.attachment("contabilidad.xlsx").send(data);
  }
  @Permiso("reportes:exportar") @Get("reports/pdf") async pdf(
    @CurrentUser() user: User,
    @Query() query: unknown,
    @Res() response: Response,
  ) {
    const data = await this.operations.pdf(
      user,
      parse(reportFilterSchema, query),
    );
    response
      .type("application/pdf")
      .setHeader(
        "Content-Disposition",
        'attachment; filename="transporteops-seleccion.pdf"',
      );
    response.send(data);
  }
}
