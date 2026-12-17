import { Module } from "@nestjs/common";
import { ImportacionController } from "./importacion.controller";
import { ImportacionService } from "./importacion.service";
import { ImportQualityController } from "./import-quality.controller";
import { ImportQualityService } from "./import-quality.service";
@Module({
  controllers: [ImportQualityController, ImportacionController],
  providers: [ImportacionService, ImportQualityService],
})
export class ImportacionModule {}
