import { Module } from "@nestjs/common";
import { RutasController } from "./rutas.controller";
import { RutasService } from "./rutas.service";
import { RoutePlanningController } from "./route-planning.controller";
import { RoutePlanningService } from "./route-planning.service";
@Module({
  controllers: [RutasController, RoutePlanningController],
  providers: [RutasService, RoutePlanningService],
  exports: [RutasService],
})
export class RutasModule {}
