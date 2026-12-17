import { Controller, Get, Inject } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import type { User } from "../../domain/types";
import { OperationsMetricsService } from "./operations-metrics.service";

@Controller("reports")
export class OperationsMetricsController {
  constructor(@Inject(OperationsMetricsService) private readonly service: OperationsMetricsService) {}
  @Permiso("dashboard:operativo") @Get("operations") operational(@CurrentUser() user: User) { return this.service.operational(user); }
  @Permiso("dashboard:ejecutivo") @Get("operations-summary") executive(@CurrentUser() user: User) { return this.service.executive(user); }
}
