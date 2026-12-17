import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../../database/store.service";
import { AppState, User, Vehicle } from "../../../domain/types";
import { requirePermission } from "../../../common/permissions/permissions.service";
import { audit } from "../../auditoria/auditoria.service";
import { addDriver } from "../conductores/conductores.service";
import { pairVehicleDriverSchema, vehicleDriverSchema, vehicleSchema, updateVehicleSchema } from "./dto/create-vehiculo.dto";
import {
  ensureCatalogIdle,
  normalizePlate,
  requireActiveCompany,
  resolveCompany,
  validPhone,
} from "../catalog.helpers";
function addVehicle(state: AppState, user: User, input: z.infer<typeof vehicleSchema>) {
  if (
    state.vehicles.some(
      (v) => normalizePlate(v.plate) === normalizePlate(input.plate),
    )
  )
    throw new ConflictException("Ya existe un vehículo con esta placa.");
  const company = resolveCompany(state, user, input);
  requireActiveCompany(state, company.id);
  const vehicle: Vehicle = {
    ...input,
    capacity: input.capacity ?? 0,
    id: randomUUID(),
    company: company.name,
    companyId: company.id,
    blocked: false,
    active: true,
  };
  state.vehicles.push(vehicle);
  audit(state, user, "VEHICULO_CREADO", vehicle.plate);
  return vehicle;
}

@Injectable()
export class VehiculosService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "vehiculos:leer");
    return (await this.store.repository.read()).vehicles;
  }
  async createVehicle(user: User, input: z.infer<typeof vehicleSchema>) {
    requirePermission(user, "vehiculos:crear");
    return this.store.repository.mutate(state => addVehicle(state, user, input));
  }
  async pairDriver(user: User, id: string, input: z.infer<typeof pairVehicleDriverSchema>) {
    requirePermission(user, "flota:pareja");
    return this.store.repository.mutate((state) => {
      const vehicle = state.vehicles.find((item) => item.id === id);
      if (!vehicle) throw new NotFoundException("El vehículo no existe.");
      const driver = state.drivers.find((item) => item.id === input.driverId);
      if (!driver) throw new NotFoundException("El conductor no existe.");
      if (vehicle.active === false || driver.active === false)
        throw new BadRequestException("La pareja requiere un vehículo y un conductor activos.");
      ensureCatalogIdle(state, "vehicleId", id);
      ensureCatalogIdle(state, "driverId", driver.id);
      if (!validPhone(driver.phone))
        throw new BadRequestException("Completa un teléfono válido antes de vincular al conductor.");
      if (state.vehicles.some((item) => item.id !== id && item.ownerDriverId === driver.id))
        throw new ConflictException("El conductor ya está vinculado a otra placa.");
      if (vehicle.ownerDriverId === driver.id)
        throw new BadRequestException("Ese conductor ya es la pareja fija de esta placa.");
      const previousDriverId = vehicle.ownerDriverId ?? null;
      vehicle.ownerDriverId = driver.id;
      audit(state, user, "PAREJA_FLOTA_ACTUALIZADA", `${vehicle.plate}: ${previousDriverId ?? "sin pareja"} → ${driver.id}. ${input.reason}`);
      return vehicle;
    });
  }
  async createWithDriver(user: User, input: z.infer<typeof vehicleDriverSchema>) {
    requirePermission(user, "vehiculos:crear");
    requirePermission(user, "conductores:crear");
    return this.store.repository.mutate(state => {
      const { name, phone, ...unit } = input;
      const vehicle = addVehicle(state, user, unit);
      const driver = addDriver(state, user, { name, phone, companyId: vehicle.companyId ?? undefined });
      vehicle.ownerDriverId = driver.id;
      return { vehicle, driver };
    });
  }
  async update(
    user: User,
    id: string,
    input: z.infer<typeof updateVehicleSchema>,
  ) {
    requirePermission(user, "vehiculos:editar");
    return this.store.repository.mutate((state) => {
      const vehicle = state.vehicles.find((item) => item.id === id);
      if (!vehicle) throw new NotFoundException("El vehículo no existe.");
      ensureCatalogIdle(state, "vehicleId", id);
      const company = resolveCompany(state, user, input, vehicle);
      const next = {
        ...vehicle,
        ...input,
        company: company.name,
        companyId: company.id,
      };
      if (
        state.vehicles.some(
          (item) =>
            item.id !== id &&
            normalizePlate(item.plate) === normalizePlate(next.plate),
        )
      )
        throw new ConflictException("Ya existe un vehículo con esta placa.");
      if (next.active !== false) requireActiveCompany(state, company.id);
      const before = JSON.stringify(vehicle);
      Object.assign(vehicle, next);
      audit(
        state,
        user,
        "VEHICULO_EDITADO",
        id + ": " + before + " → " + JSON.stringify(vehicle),
      );
      return vehicle;
    });
  }
}
