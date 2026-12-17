import { Module } from "@nestjs/common";
import { ArrastresController } from "./arrastres.controller";
import { ArrastresService } from "./arrastres.service";
@Module({
  controllers: [ArrastresController],
  providers: [ArrastresService],
  exports: [ArrastresService],
})
export class ArrastresModule {}
