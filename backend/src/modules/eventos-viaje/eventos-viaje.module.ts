import { Module } from "@nestjs/common";
import { EventosViajeController } from "./eventos-viaje.controller";
import { EventosViajeService } from "./eventos-viaje.service";
@Module({
  controllers: [EventosViajeController],
  providers: [EventosViajeService],
  exports: [EventosViajeService],
})
export class EventosViajeModule {}
