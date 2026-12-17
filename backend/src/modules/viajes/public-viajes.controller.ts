import { Body, Controller, Inject, Param, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Public } from "../../common/decorators/public.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import { DocumentosService } from "../documentos/documentos.service";
import { ViajesService } from "./viajes.service";
import { publicTripIdentifySchema, publicTripStageSchema, publicTripStartSchema } from "./dto/public-viaje.dto";

@Controller("public/trips")
export class PublicViajesController {
  constructor(
    @Inject(ViajesService) private readonly operations: ViajesService,
    @Inject(DocumentosService) private readonly documents: DocumentosService,
  ) {}
  @Public()
  @Post("identify")
  identify(@Body() body: unknown) {
    const input = parse(publicTripIdentifySchema, body);
    return this.operations.publicIdentify(input.plate, input.driverName);
  }
  @Public()
  @Post(":id/rest/start")
  startRest(@Param("id") id: string, @Body() body: unknown) {
    const input = parse(publicTripIdentifySchema, body);
    return this.operations.publicStartRest(id, input.plate, input.driverName);
  }
  @Public()
  @Post(":id/turn-request")
  requestTurn(@Param("id") id: string, @Body() body: unknown) {
    const input = parse(publicTripIdentifySchema, body);
    return this.operations.publicTurnRequest(id, input.plate, input.driverName);
  }
  @Public()
  @Post("start")
  start(@Body() body: unknown) {
    return this.operations.publicStart(parse(publicTripStartSchema, body));
  }
  @Public()
  @Post(":id/stage")
  @UseInterceptors(FileInterceptor("photo", { limits: { files: 1, fileSize: 300 * 1024, fields: 8, fieldSize: 2000 } }))
  async stage(@Param("id") id: string, @UploadedFile() photo: Express.Multer.File | undefined, @Body() body: unknown) {
    const input = parse(publicTripStageSchema, body);
    const trip = await this.operations.publicStage(id, input, Boolean(photo));
    const initialNote = trip.events.find((event) => event.stage === "PROGRAMADO")?.note ?? "";
    const isEmptyTrip = initialNote.includes("Estado de carga: VACIO");
    if (photo && !isEmptyTrip) {
      await this.documents.create(
        { id, name: input.driverName, email: `public-${id}@local`, role: "SUPERVISOR", permisos: ["documentos:crear"] },
        photo,
        { entityType: "TRIP", entityId: id, category: "Evidencia de desembarque" },
      );
    }
    return trip;
  }
}
