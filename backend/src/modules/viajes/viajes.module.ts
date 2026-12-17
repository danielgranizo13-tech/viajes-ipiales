import { Module } from "@nestjs/common";
import { ViajesController } from "./viajes.controller";
import { PublicViajesController } from "./public-viajes.controller";
import { PublicAvailabilityController } from "./public-availability.controller";
import { ViajesService } from "./viajes.service";
import { DraftsController } from "./drafts.controller";
import { DraftsService } from "./drafts.service";
import { DocumentosModule } from "../documentos/documentos.module";
@Module({
  imports: [DocumentosModule],
  controllers: [ViajesController, DraftsController, PublicViajesController, PublicAvailabilityController],
  providers: [ViajesService, DraftsService],
  exports: [ViajesService],
})
export class ViajesModule {}
