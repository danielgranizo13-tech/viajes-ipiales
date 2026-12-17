import { Module } from "@nestjs/common";
import { ReportesController } from "./reportes.controller";
import { ReportesService } from "./reportes.service";
import { OperationsMetricsController } from "./operations-metrics.controller";
import { OperationsMetricsService } from "./operations-metrics.service";
import { RouteReportController } from "./route-report.controller";
import { RouteReportService } from "./route-report.service";
@Module({
  controllers: [ReportesController, OperationsMetricsController, RouteReportController],
  providers: [ReportesService, OperationsMetricsService, RouteReportService],
  exports: [ReportesService],
})
export class ReportesModule {}
