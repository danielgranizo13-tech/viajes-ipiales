import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../../database/store.service";
import { AppState, User, Driver } from "../../../domain/types";
import { requirePermission } from "../../../common/permissions/permissions.service";
import { audit } from "../../auditoria/auditoria.service";
import { driverSchema, updateDriverSchema } from "./dto/create-conductor.dto";
import {
  ensureCatalogIdle,
  requireActiveCompany,
  resolveCompany,
  validPhone,
} from "../catalog.helpers";
export function addDriver(state: AppState, user: User, input: z.infer<typeof driverSchema>) {
  if (!validPhone(input.phone))
    throw new BadRequestException(
      "Ingresa un teléfono válido con al menos cinco dígitos.",
    );
  const company = resolveCompany(state, user, input);
  requireActiveCompany(state, company.id);
  const driver: Driver = {
    ...input,
    id: randomUUID(),
    company: company.name,
    companyId: company.id,
    active: true,
  };
  state.drivers.push(driver);
  audit(state, user, "CONDUCTOR_CREADO", driver.name);
  return driver;
}

@Injectable()
export class ConductoresService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "conductores:leer");
    return (await this.store.repository.read()).drivers;
  }
  async createDriver(user: User, input: z.infer<typeof driverSchema>) {
    requirePermission(user, "conductores:crear");
    return this.store.repository.mutate(state => addDriver(state, user, input));
  }
  async update(
    user: User,
    id: string,
    input: z.infer<typeof updateDriverSchema>,
  ) {
    requirePermission(user, "conductores:editar");
    return this.store.repository.mutate((state) => {
      const driver = state.drivers.find((item) => item.id === id);
      if (!driver) throw new NotFoundException("El conductor no existe.");
      ensureCatalogIdle(state, "driverId", id);
      const company = resolveCompany(state, user, input, driver);
      const next = {
        ...driver,
        ...input,
        company: company.name,
        companyId: company.id,
      };
      if (next.active !== false) {
        if (!validPhone(next.phone))
          throw new BadRequestException(
            "Completa un teléfono válido antes de activar el conductor.",
          );
        requireActiveCompany(state, company.id);
      }
      const before = JSON.stringify(driver);
      Object.assign(driver, next);
      audit(
        state,
        user,
        "CONDUCTOR_EDITADO",
        id + ": " + before + " → " + JSON.stringify(driver),
      );
      return driver;
    });
  }
}
