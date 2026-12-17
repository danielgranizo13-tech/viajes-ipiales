import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AuthGuard } from "./common/guards/auth.guard";
import { DatabaseModule } from "./database/database.module";
import { AuditoriaModule } from "./modules/auditoria/auditoria.module";
import { AuthModule } from "./modules/auth/auth.module";
import { ContabilidadModule } from "./modules/contabilidad/contabilidad.module";
import { DisponibilidadModule } from "./modules/disponibilidad/disponibilidad.module";
import { EventosViajeModule } from "./modules/eventos-viaje/eventos-viaje.module";
import { IncidentesModule } from "./modules/incidentes/incidentes.module";
import { ConductoresModule } from "./modules/maestros/conductores/conductores.module";
import { RutasModule } from "./modules/maestros/rutas/rutas.module";
import { VehiculosModule } from "./modules/maestros/vehiculos/vehiculos.module";
import { ReportesModule } from "./modules/reportes/reportes.module";
import { UsuariosModule } from "./modules/usuarios/usuarios.module";
import { ViajesModule } from "./modules/viajes/viajes.module";
import { PermissionsModule } from "./common/permissions/permissions.module";
import { RolesModule } from "./modules/roles/roles.module";
import { ImportacionModule } from "./modules/importacion/importacion.module";
import { DocumentosModule } from "./modules/documentos/documentos.module";
import { AlertasModule } from "./modules/alertas/alertas.module";
import { LedgerModule } from "./modules/contabilidad/ledger.module";
import { EmpresasModule } from "./modules/maestros/empresas/empresas.module";
import { ArrastresModule } from "./modules/maestros/arrastres/arrastres.module";
@Module({
  imports: [
    DatabaseModule,
    PermissionsModule,
    RolesModule,
    ImportacionModule,
    DocumentosModule,
    AlertasModule,
    LedgerModule,
    EmpresasModule,
    ArrastresModule,
    AuthModule,
    AuditoriaModule,
    ViajesModule,
    EventosViajeModule,
    IncidentesModule,
    ContabilidadModule,
    UsuariosModule,
    VehiculosModule,
    ConductoresModule,
    RutasModule,
    DisponibilidadModule,
    ReportesModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
