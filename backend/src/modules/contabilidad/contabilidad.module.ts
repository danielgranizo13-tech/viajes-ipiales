import { Module } from "@nestjs/common";
import { ContabilidadController } from "./contabilidad.controller";
import { ContabilidadService } from "./contabilidad.service";
import { OperationDetailController } from "./operation-detail.controller";
import { OperationDetailService } from "./operation-detail.service";
import { ReportesModule } from "../reportes/reportes.module";
@Module({
  imports: [ReportesModule],
  controllers: [ContabilidadController, OperationDetailController],
  providers: [ContabilidadService, OperationDetailService],
  exports: [ContabilidadService],
})
export class ContabilidadModule {}
