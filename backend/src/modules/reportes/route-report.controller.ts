import { Body, Controller, Get, Inject, Param, Post, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import { RouteReportService, createWorkbookRowSchema, carrierCountrySchema, carrierExcelFilterSchema, routeReportFilterSchema, routeReportInputSchema } from "./route-report.service";

@Controller("reports/routes")
export class RouteReportController {
  constructor(@Inject(RouteReportService) private readonly service: RouteReportService) {}
  @Permiso("informes_ruta:editar") @Post() create(@CurrentUser() user: User, @Body() body: unknown) {
    return this.service.create(user, parse(createWorkbookRowSchema, body));
  }
  @Permiso("informes_ruta:leer") @Get() list(@CurrentUser() user: User, @Query() query: unknown) {
    return this.service.list(user, parse(routeReportFilterSchema, query));
  }
  @Permiso("informes_ruta:exportar") @Get("excel") async excel(@CurrentUser() user: User, @Query() query: unknown, @Res() response: Response) {
    const data = await this.service.excel(user, parse(routeReportFilterSchema, query));
    response.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .setHeader("Content-Disposition", 'attachment; filename="informe-ipiales-peru.xlsx"');
    response.send(data);
  }
  @Permiso("informes_ruta:leer") @Get("carriers") carriers(@CurrentUser() user: User, @Query("country") country: unknown) {
    return this.service.carriers(user, parse(carrierCountrySchema, country));
  }
  @Permiso("informes_ruta:exportar") @Get("carriers/excel") async carrierExcel(@CurrentUser() user: User, @Query("country") country: unknown, @Res() response: Response) {
    const scope = parse(carrierExcelFilterSchema, country);
    const data = await this.service.carrierExcel(user, scope);
    response.attachment(`transportistas-${scope === "Perú" ? "peru" : scope.toLowerCase()}.xlsx`).send(data);
  }
  @Permiso("informes_ruta:leer") @Get(":id") get(@CurrentUser() user: User, @Param("id") id: string) {
    return this.service.get(user, id);
  }
  @Permiso("informes_ruta:editar") @Put(":id") save(@CurrentUser() user: User, @Param("id") id: string, @Body() body: unknown) {
    return this.service.save(user, id, parse(routeReportInputSchema, body));
  }
}
