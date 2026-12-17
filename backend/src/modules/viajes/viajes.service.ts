import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import {
  AppState,
  Trip,
  TurnRequest,
  User,
  isActiveTrip,
} from "../../domain/types";
import { blankAccounting } from "../../domain/seed";
import { requirePermission } from "../../common/permissions/permissions.service";
import { findTrip, projectTrip } from "./viajes.helpers";
import { audit } from "../auditoria/auditoria.service";

import { reportKind } from "@transporte/shared/route-report";
import { validateRouteFields } from "../reportes/route-fields";
import { tripSchema } from "./dto/create-viaje.dto";
import { estimateSchema } from "./dto/update-estimate.dto";
import { cancelTripSchema, reassignTripSchema } from "./dto/manage-viaje.dto";
import {
  publicTripStageSchema,
  publicTripStartSchema,
} from "./dto/public-viaje.dto";
import { requireActiveCompany, validPhone } from "../maestros/catalog.helpers";

const turnOrder = (requests: TurnRequest[]) =>
  requests.sort(
    (a, b) =>
      a.requestedAt.localeCompare(b.requestedAt) || a.sequence - b.sequence,
  );
function turnView(state: AppState, request: TurnRequest) {
  const waiting = turnOrder(
    state.turnRequests.filter((item) => item.status === "WAITING"),
  );
  const vehicle = state.vehicles.find((item) => item.id === request.vehicleId);
  const driver = state.drivers.find((item) => item.id === request.driverId);
  const trip = state.trips.find((item) => item.id === request.tripId);
  return {
    id: request.id,
    code: request.code,
    status: request.status,
    arrivalAt: request.arrivalAt,
    requestedAt: request.requestedAt,
    calledAt: request.calledAt,
    plate: vehicle?.plate ?? "",
    driverName: driver?.name ?? "",
    tripCode: trip?.code ?? "",
    tripStage: trip?.stage ?? "HISTORICO",
    position:
      request.status === "WAITING"
        ? waiting.findIndex((item) => item.id === request.id) + 1
        : null,
  };
}
function requireTurnManager(user: User) {
  requirePermission(user, "viajes:leer");
  if (user.role !== "ADMIN" && user.role !== "SUPERVISOR")
    throw new ForbiddenException(
      "Solo ADMIN o SUPERVISOR puede administrar la fila de turnos.",
    );
}

function assignableResources(
  state: AppState,
  ids: {
    vehicleId: string;
    driverId: string;
    routeId: string;
    trailerId?: string | null;
  },
  excludingTrip?: string,
) {
  const vehicle = state.vehicles.find((item) => item.id === ids.vehicleId);
  const driver = state.drivers.find((item) => item.id === ids.driverId);
  const route = state.routes.find((item) => item.id === ids.routeId);
  const trailer = ids.trailerId
    ? state.trailers.find((item) => item.id === ids.trailerId)
    : undefined;
  if (
    !vehicle ||
    !driver ||
    !route ||
    vehicle.active === false ||
    driver.active === false ||
    route.active === false
  )
    throw new BadRequestException(
      "Selecciona un vehículo, conductor y ruta activos.",
    );
  if (!vehicle.ownerDriverId)
    throw new ConflictException(
      "Asigna una pareja fija de conductor a esta placa en el catálogo antes de programar.",
    );
  if (vehicle.ownerDriverId !== driver.id)
    throw new ConflictException(
      "El conductor seleccionado no es el propietario registrado de esta placa.",
    );
  if (
    state.vehicles.some(
      (item) => item.id !== vehicle.id && item.ownerDriverId === driver.id,
    )
  )
    throw new ConflictException("El conductor ya está vinculado a otra placa.");
  if (!validPhone(driver.phone))
    throw new BadRequestException(
      "Completa el teléfono del conductor antes de asignarlo.",
    );
  requireActiveCompany(state, vehicle.companyId);
  requireActiveCompany(state, driver.companyId);
  if (vehicle.blocked)
    throw new ConflictException("El vehículo tiene un bloqueo activo.");
  if (ids.trailerId && (!trailer || !trailer.active))
    throw new BadRequestException("Selecciona un arrastre activo.");
  if (trailer) requireActiveCompany(state, trailer.companyId);
  const active = state.trips.filter(
    (trip) => trip.id !== excludingTrip && isActiveTrip(trip),
  );
  if (active.some((trip) => trip.vehicleId === vehicle.id))
    throw new ConflictException(
      "El vehículo ya tiene un viaje activo o reservado.",
    );
  if (active.some((trip) => trip.driverId === driver.id))
    throw new ConflictException(
      "El conductor ya tiene un viaje activo o reservado.",
    );
  if (trailer && active.some((trip) => trip.trailerId === trailer.id))
    throw new ConflictException(
      "El arrastre ya tiene un viaje activo o reservado.",
    );
  return { vehicle, driver, route, trailer };
}
function ensureNotStarted(trip: Trip) {
  if (
    trip.stage !== "PROGRAMADO" ||
    trip.historical ||
    trip.events.some((event) => event.stage !== "PROGRAMADO")
  )
    throw new ConflictException(
      "Esta operación sólo está disponible para viajes programados que no han iniciado.",
    );
  if (trip.blocked)
    throw new ConflictException(
      "Resuelve el bloqueo del viaje antes de realizar esta operación.",
    );
  if (trip.accounting.closed || trip.accounting.paid)
    throw new ConflictException(
      "El viaje tiene contabilidad cerrada o pagada.",
    );
}
export function createTripInState(
  state: AppState,
  user: User,
  input: z.infer<typeof tripSchema>,
) {
  const { vehicle, route, trailer } = assignableResources(state, input);
  const departure = Date.parse(input.departureAt);
  if (
    !Number.isFinite(departure) ||
    departure < Date.now() - 86400000 ||
    departure > Date.now() + 365 * 86400000
  )
    throw new BadRequestException(
      "La salida debe estar entre ayer y los próximos 365 días. Para históricos utiliza un proceso de importación.",
    );
  const year = new Date().getFullYear();
  const prefix = `VJ-${year}-`;
  const sequence =
    Math.max(
      0,
      ...state.trips
        .filter((t) => t.code.startsWith(prefix))
        .map((t) => Number(t.code.slice(prefix.length)) || 0),
    ) + 1;
  const { reportFields, ...tripInput } = input;
  const trip: Trip = {
    ...tripInput,
    companyId: vehicle.companyId,
    trailerId: trailer?.id ?? null,
    id: randomUUID(),
    code: prefix + String(sequence).padStart(4, "0"),
    departureAt: new Date(departure).toISOString(),
    estimatedAvailableAt: new Date(
      departure + route.cycleDays * 86400000,
    ).toISOString(),
    stage: "PROGRAMADO",
    blocked: false,
    events: [
      {
        id: randomUUID(),
        stage: "PROGRAMADO",
        at: new Date().toISOString(),
        note: "Viaje creado y recursos reservados.",
        userName: user.name,
      },
    ],
    accounting: blankAccounting(),
  };
  if (reportFields && Object.keys(reportFields).length) {
    requirePermission(user, "informes_ruta:editar");
    const kind = reportKind(
      route.country,
      `${route.destination} ${route.name}`,
    );
    if (!kind)
      throw new BadRequestException(
        "Esta ruta no tiene ficha de Ipiales o Perú.",
      );
    const fields = validateRouteFields(kind, reportFields, "trip");
    state.operationDetails.push({
      id: randomUUID(),
      tripId: trip.id,
      planilla: String(fields.planilla ?? ""),
      cpi: String(fields.cpi ?? ""),
      carrierInvoice: String(fields.facturaTrans ?? ""),
      cashReference: "",
      note: "",
      reportFields: fields,
      updatedAt: new Date().toISOString(),
      updatedBy: user.id,
    });
  }
  state.trips.push(trip);
  audit(
    state,
    user,
    "VIAJE_CREADO",
    `${trip.code}: ${vehicle.plate} · ${route.name}`,
  );
  return projectTrip(trip, user);
}
@Injectable()
export class ViajesService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "viajes:leer");
    return (await this.store.repository.read()).trips.map((trip) =>
      projectTrip(trip),
    );
  }
  async createTrip(user: User, input: z.infer<typeof tripSchema>) {
    requirePermission(user, "viajes:crear");
    return this.store.repository.mutate((state) =>
      createTripInState(state, user, input),
    );
  }
  async publicIdentify(plate: string, driverName: string) {
    const state = await this.store.repository.read();
    const vehicle = state.vehicles.find(
      (item) => item.plate.trim().toUpperCase() === plate,
    );
    const driver = state.drivers.find(
      (item) =>
        item.name.trim().toLocaleLowerCase() ===
        driverName.trim().toLocaleLowerCase(),
    );
    if (vehicle && (vehicle.active === false || vehicle.blocked))
      throw new BadRequestException("La placa no está habilitada.");
    if (driver && driver.active === false)
      throw new BadRequestException("El conductor no está habilitado.");
    const activeTrip =
      vehicle &&
      state.trips.find(
        (trip) => trip.vehicleId === vehicle.id && isActiveTrip(trip),
      );
    if (activeTrip && activeTrip.sourceReference !== "FORMULARIO_PUBLICO")
      throw new ConflictException(
        "Esta placa tiene un viaje activo administrado desde la plataforma.",
      );
    if (activeTrip && activeTrip.driverId !== driver?.id)
      throw new ConflictException(
        "Esta placa ya tiene un viaje activo con otro conductor.",
      );
    if (
      driver &&
      state.trips.some(
        (trip) =>
          trip.driverId === driver.id &&
          isActiveTrip(trip) &&
          trip.id !== activeTrip?.id,
      )
    )
      throw new ConflictException("Este conductor ya tiene otro viaje activo.");
    const conflictingTurn = state.turnRequests.find(
      (item) =>
        (item.status === "WAITING" || item.status === "CALLED") &&
        (item.vehicleId === vehicle?.id || item.driverId === driver?.id),
    );
    if (
      conflictingTurn &&
      (conflictingTurn.vehicleId !== vehicle?.id ||
        conflictingTurn.driverId !== driver?.id)
    )
      throw new ConflictException(
        "Esta placa o conductor ya tiene una solicitud de turno activa con otros datos.",
      );
    const turnRequest =
      vehicle && driver
        ? turnOrder(
            state.turnRequests.filter(
              (item) =>
                item.vehicleId === vehicle.id &&
                item.driverId === driver.id &&
                (item.status === "WAITING" || item.status === "CALLED"),
            ),
          )[0]
        : undefined;
    const turnTrip =
      !activeTrip && vehicle && driver
        ? [...state.trips]
            .filter(
              (trip) =>
                trip.vehicleId === vehicle.id &&
                trip.driverId === driver.id &&
                trip.sourceReference === "FORMULARIO_PUBLICO" &&
                trip.stage === "DISPONIBLE" &&
                trip.events.some((event) => event.stage === "DESCARGANDO"),
            )
            .sort((a, b) => b.departureAt.localeCompare(a.departureAt))[0]
        : undefined;
    return {
      plate,
      driverName: driver?.name ?? driverName.trim(),
      needsPhone: !driver,
      activeTrip: activeTrip ? projectTrip(activeTrip) : null,
      turnTrip: turnTrip ? projectTrip(turnTrip) : null,
      turnRequest: turnRequest ? turnView(state, turnRequest) : null,
    };
  }
  async publicTurnRequest(id: string, plate: string, driverName: string) {
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      const vehicle = state.vehicles.find((item) => item.id === trip.vehicleId);
      const driver = state.drivers.find((item) => item.id === trip.driverId);
      if (
        !vehicle ||
        !driver ||
        vehicle.plate !== plate ||
        driver.name.trim().toLocaleLowerCase() !==
          driverName.trim().toLocaleLowerCase()
      )
        throw new ConflictException(
          "La placa y el nombre no corresponden a este viaje.",
        );
      if (
        trip.sourceReference !== "FORMULARIO_PUBLICO" ||
        !trip.events.some((event) => event.stage === "DESCARGANDO")
      )
        throw new ConflictException(
          "El turno se solicita desde un viaje del formulario público.",
        );
      const prior = state.turnRequests.find((item) => item.tripId === trip.id);
      if (prior) {
        if (prior.status === "WAITING" || prior.status === "CALLED")
          return turnView(state, prior);
        throw new ConflictException(
          "Este viaje ya tiene una solicitud de turno finalizada.",
        );
      }
      if (
        trip.stage !== "DISPONIBLE" ||
        !trip.events.some((event) => event.stage === "DISPONIBLE")
      )
        throw new ConflictException(
          "Primero registra la llegada al patio al finalizar el viaje.",
        );
      if (
        state.turnRequests.some(
          (item) =>
            item.vehicleId === vehicle.id &&
            item.driverId === driver.id &&
            (item.status === "WAITING" || item.status === "CALLED"),
        )
      )
        throw new ConflictException(
          "Ya existe una solicitud activa para esta placa y conductor.",
        );
      const year = new Date().getFullYear();
      const prefix = `TN-${year}-`;
      const sequence =
        Math.max(
          0,
          ...state.turnRequests
            .filter((item) => item.code.startsWith(prefix))
            .map((item) => item.sequence),
        ) + 1;
      const arrival = trip.events.find(
        (event) => event.stage === "DISPONIBLE",
      )!;
      const requestedAt = new Date().toISOString();
      const restEvents = trip.events.filter(
        (event) =>
          event.stage === "DESCANSO" &&
          (event.note === "Descanso iniciado" ||
            event.note === "Descanso finalizado"),
      );
      if (restEvents.at(-1)?.note === "Descanso iniciado") {
        trip.events.push({
          id: randomUUID(),
          stage: "DESCANSO",
          at: requestedAt,
          note: "Descanso finalizado",
          userName: driver.name,
        });
        audit(
          state,
          {
            id: driver.id,
            name: driver.name,
            email: `public-${driver.id}@local`,
            role: "SUPERVISOR",
            permisos: [],
          },
          "DESCANSO_FINALIZADO_PUBLICO",
          `${trip.code}: ${vehicle.plate}`,
        );
      }
      const request: TurnRequest = {
        id: randomUUID(),
        code: prefix + String(sequence).padStart(4, "0"),
        tripId: trip.id,
        vehicleId: vehicle.id,
        driverId: driver.id,
        sequence,
        arrivalAt: arrival.at,
        requestedAt,
        status: "WAITING",
        calledAt: null,
        calledBy: null,
        fulfilledAt: null,
        newTripId: null,
      };
      state.turnRequests.push(request);
      audit(
        state,
        {
          id: driver.id,
          name: driver.name,
          email: `public-${driver.id}@local`,
          role: "SUPERVISOR",
          permisos: [],
        },
        "TURNO_SOLICITADO_PUBLICO",
        `${request.code}: ${vehicle.plate} · ${trip.code}`,
      );
      return turnView(state, request);
    });
  }
  async publicStartRest(id: string, plate: string, driverName: string) {
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      const vehicle = state.vehicles.find((item) => item.id === trip.vehicleId);
      const driver = state.drivers.find((item) => item.id === trip.driverId);
      if (
        !vehicle ||
        !driver ||
        vehicle.plate !== plate ||
        driver.name.trim().toLocaleLowerCase() !==
          driverName.trim().toLocaleLowerCase()
      )
        throw new ConflictException(
          "La placa y el nombre no corresponden a este viaje.",
        );
      if (
        trip.sourceReference !== "FORMULARIO_PUBLICO" ||
        trip.stage !== "DISPONIBLE" ||
        !trip.events.some((event) => event.stage === "DESCARGANDO")
      )
        throw new ConflictException(
          "El descanso opcional se registra después de llegar al patio.",
        );
      if (state.turnRequests.some((item) => item.tripId === trip.id))
        throw new ConflictException("Ya solicitaste turno para este viaje.");
      if (
        trip.events.some(
          (event) =>
            event.stage === "DESCANSO" &&
            (event.note === "Descanso iniciado" ||
              event.note === "Descanso finalizado"),
        )
      )
        throw new ConflictException(
          "El descanso opcional ya fue registrado para este viaje.",
        );
      const now = new Date().toISOString();
      trip.events.push({
        id: randomUUID(),
        stage: "DESCANSO",
        at: now,
        note: "Descanso iniciado",
        userName: driver.name,
      });
      audit(
        state,
        {
          id: driver.id,
          name: driver.name,
          email: `public-${driver.id}@local`,
          role: "SUPERVISOR",
          permisos: [],
        },
        "DESCANSO_INICIADO_PUBLICO",
        `${trip.code}: ${vehicle.plate}`,
      );
      return projectTrip(trip);
    });
  }
  async listTurnRequests(user: User) {
    requireTurnManager(user);
    const state = await this.store.repository.read();
    return turnOrder(
      state.turnRequests.filter(
        (item) => item.status === "WAITING" || item.status === "CALLED",
      ),
    ).map((item) => turnView(state, item));
  }
  async callTurnRequest(user: User, id: string) {
    requireTurnManager(user);
    return this.store.repository.mutate((state) => {
      const request = state.turnRequests.find((item) => item.id === id);
      if (!request)
        throw new BadRequestException("La solicitud de turno no existe.");
      if (request.status === "CALLED") return turnView(state, request);
      if (request.status !== "WAITING")
        throw new ConflictException("Esta solicitud ya no está esperando.");
      if (state.turnRequests.some((item) => item.status === "CALLED"))
        throw new ConflictException(
          "Completa primero el turno que ya fue llamado.",
        );
      const first = turnOrder(
        state.turnRequests.filter((item) => item.status === "WAITING"),
      )[0];
      if (first?.id !== request.id)
        throw new ConflictException("Debes llamar el primer turno de la fila.");
      const trip = state.trips.find((item) => item.id === request.tripId);
      if (!trip || trip.stage !== "DISPONIBLE")
        throw new ConflictException(
          "El conductor debe terminar el viaje actual antes de ser llamado.",
        );
      request.status = "CALLED";
      request.calledAt = new Date().toISOString();
      request.calledBy = user.id;
      audit(state, user, "TURNO_LLAMADO", `${request.code}: ${request.tripId}`);
      return turnView(state, request);
    });
  }
  async publicStart(input: z.infer<typeof publicTripStartSchema>) {
    return this.store.repository.mutate((state) => {
      let vehicle = state.vehicles.find(
        (item) => item.plate.trim().toUpperCase() === input.plate,
      );
      if (vehicle && (vehicle.active === false || vehicle.blocked))
        throw new ConflictException("La placa no está habilitada.");
      let driver = state.drivers.find(
        (item) =>
          item.name.trim().toLocaleLowerCase() ===
          input.driverName.trim().toLocaleLowerCase(),
      );
      if (driver && driver.active === false)
        throw new ConflictException("El conductor no está habilitado.");
      const existingVehicleId = vehicle?.id;
      const active = existingVehicleId
        ? state.trips.some(
            (trip) =>
              trip.vehicleId === existingVehicleId && isActiveTrip(trip),
          )
        : false;
      if (active)
        throw new ConflictException("Esta placa ya tiene un viaje activo.");
      const existingDriverId = driver?.id;
      if (
        existingDriverId &&
        state.trips.some(
          (trip) => trip.driverId === existingDriverId && isActiveTrip(trip),
        )
      )
        throw new ConflictException(
          "Este conductor ya tiene otro viaje activo.",
        );
      const priorPublicTrip =
        existingVehicleId && existingDriverId
          ? [...state.trips]
              .filter(
                (trip) =>
                  trip.sourceReference === "FORMULARIO_PUBLICO" &&
                  trip.vehicleId === existingVehicleId &&
                  trip.driverId === existingDriverId &&
                  trip.events.some((event) => event.stage === "DESCARGANDO"),
              )
              .sort((a, b) => b.departureAt.localeCompare(a.departureAt))[0]
          : undefined;
      const conflictingTurn = state.turnRequests.find(
        (item) =>
          (item.status === "WAITING" || item.status === "CALLED") &&
          (item.vehicleId === existingVehicleId ||
            item.driverId === existingDriverId),
      );
      if (
        conflictingTurn &&
        (conflictingTurn.vehicleId !== existingVehicleId ||
          conflictingTurn.driverId !== existingDriverId)
      )
        throw new ConflictException(
          "Esta placa o conductor ya tiene una solicitud de turno activa con otros datos.",
        );
      const activeTurn =
        existingVehicleId && existingDriverId
          ? state.turnRequests.find(
              (item) =>
                item.vehicleId === existingVehicleId &&
                item.driverId === existingDriverId &&
                (item.status === "WAITING" || item.status === "CALLED"),
            )
          : undefined;
      if (priorPublicTrip && activeTurn?.status !== "CALLED")
        throw new ConflictException(
          activeTurn?.status === "WAITING"
            ? "Ya estás en la fila; registra el siguiente viaje cuando te llamen."
            : "Solicita tu turno al llegar y espera a que el supervisor te llame.",
        );
      if (
        activeTurn?.status === "CALLED" &&
        activeTurn.tripId !== priorPublicTrip?.id
      )
        throw new ConflictException(
          "El turno llamado no corresponde al último viaje de esta placa.",
        );
      if (!driver) {
        if (!input.phone || !validPhone(input.phone))
          throw new BadRequestException(
            "Ingresa un teléfono válido para registrar al conductor por primera vez.",
          );
        driver = {
          id: randomUUID(),
          name: input.driverName.trim(),
          phone: input.phone,
          company: "",
          active: true,
        };
        state.drivers.push(driver);
      }
      if (!vehicle) {
        vehicle = {
          id: randomUUID(),
          plate: input.plate,
          company: "",
          capacity: 0,
          blocked: false,
          active: true,
        };
        state.vehicles.push(vehicle);
      }
      const driverId = driver.id;
      const vehicleId = vehicle.id;
      const now = new Date().toISOString();
      const prefix = `VJ-${new Date().getFullYear()}-`;
      const sequence =
        Math.max(
          0,
          ...state.trips
            .filter((item) => item.code.startsWith(prefix))
            .map((item) => Number(item.code.slice(prefix.length)) || 0),
        ) + 1;
      const trip: Trip = {
        id: randomUUID(),
        code: prefix + String(sequence).padStart(4, "0"),
        vehicleId,
        driverId,
        routeId: null,
        declaredRoute: input.routeText,
        sourceReference: "FORMULARIO_PUBLICO",
        companyId: vehicle.companyId,
        trailerId: null,
        departureAt: now,
        estimatedAvailableAt: null,
        stage: "PROGRAMADO",
        cargo: input.cargo,
        client: input.client,
        blocked: false,
        events: [
          {
            id: randomUUID(),
            stage: "PROGRAMADO",
            at: now,
            note: `Estado de carga: ${input.loadStatus}. Salida: ${input.origin}. Destino: ${input.destination}. Ruta declarada: ${input.routeText}. Viaje registrado; pendiente de revisión.`,
            userName: driver.name,
          },
        ],
        accounting: blankAccounting(),
      };
      state.trips.push(trip);
      if (activeTurn?.status === "CALLED") {
        activeTurn.status = "FULFILLED";
        activeTurn.fulfilledAt = now;
        activeTurn.newTripId = trip.id;
      }
      audit(
        state,
        {
          id: driver.id,
          name: driver.name,
          email: `public-${driver.id}@local`,
          role: "SUPERVISOR",
          permisos: [],
        },
        "VIAJE_CREADO_PUBLICO",
        `${trip.code}: ${vehicle.plate} · ${input.routeText}`,
      );
      return projectTrip(trip);
    });
  }
  async publicStage(
    id: string,
    input: z.infer<typeof publicTripStageSchema>,
    hasPhoto = false,
  ) {
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      const vehicle = state.vehicles.find((item) => item.id === trip.vehicleId);
      const driver = state.drivers.find((item) => item.id === trip.driverId);
      if (
        !vehicle ||
        !driver ||
        vehicle.plate !== input.plate ||
        driver.name.trim().toLocaleLowerCase() !==
          input.driverName.trim().toLocaleLowerCase()
      )
        throw new ConflictException(
          "La placa y el nombre no corresponden a este viaje.",
        );
      const initialNote =
        trip.events.find((event) => event.stage === "PROGRAMADO")?.note ?? "";
      const isEmptyTrip = initialNote.includes("Estado de carga: VACIO");
      if (input.stage === "DESEMBARQUE" && !isEmptyTrip && !hasPhoto)
        throw new BadRequestException(
          "La foto de desembarque tomada en el momento es obligatoria para viajes LLENOS.",
        );
      const sequence = [
        "SALIDA",
        "EN_RUTA",
        "LLEGADA",
        "DESEMBARQUE",
        "RETORNO",
      ] as const;
      const internal = [
        "CARGANDO",
        "EN_RUTA",
        "DESCARGANDO",
        "RETORNANDO",
        "DISPONIBLE",
      ] as const;
      const current = trip.events.filter(
        (event) => event.stage !== "PROGRAMADO",
      ).length;
      if (sequence[current] !== input.stage)
        throw new ConflictException(
          `La siguiente actualización debe ser: ${sequence[current] || "ninguna"}.`,
        );
      const now = new Date().toISOString();
      trip.stage = internal[current];
      if (trip.stage === "DISPONIBLE") trip.estimatedAvailableAt = now;
      trip.events.push({
        id: randomUUID(),
        stage: trip.stage,
        at: now,
        note: `Lugar: ${input.location}. ${input.note}`.trim(),
        userName: driver.name,
      });
      audit(
        state,
        {
          id: driver.id,
          name: driver.name,
          email: `public-${driver.id}@local`,
          role: "SUPERVISOR",
          permisos: [],
        },
        "VIAJE_ETAPA_PUBLICA",
        `${trip.code}: ${input.stage}. ${input.location}`,
      );
      return projectTrip(trip);
    });
  }
  async estimate(
    user: User,
    id: string,
    input: z.infer<typeof estimateSchema>,
  ) {
    requirePermission(user, "viajes:estimacion");
    const timestamp = Date.parse(input.estimatedAvailableAt);
    if (
      !Number.isFinite(timestamp) ||
      timestamp <= Date.now() ||
      timestamp > Date.now() + 365 * 86400000
    )
      throw new BadRequestException(
        "La estimación debe ser futura y estar dentro de los próximos 365 días.",
      );
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      if (!isActiveTrip(trip))
        throw new ConflictException(
          "No puedes cambiar la estimación de un viaje finalizado.",
        );
      const previous = trip.estimatedAvailableAt;
      trip.estimatedAvailableAt = new Date(timestamp).toISOString();
      audit(
        state,
        user,
        "VIAJE_ESTIMACION",
        `${trip.code}: ${previous} → ${trip.estimatedAvailableAt}. ${input.note}`,
      );
      return projectTrip(trip, user);
    });
  }
  async cancel(
    user: User,
    id: string,
    input: z.infer<typeof cancelTripSchema>,
  ) {
    requirePermission(user, "viajes:cancelar");
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      ensureNotStarted(trip);
      if (
        state.vehicles.find((vehicle) => vehicle.id === trip.vehicleId)?.blocked
      )
        throw new ConflictException(
          "Resuelve el bloqueo del vehículo antes de cancelar.",
        );
      if (
        state.invoices.some((item) => item.tripId === id) ||
        state.payments.some((item) => item.tripId === id) ||
        state.expenses.some((item) => item.tripId === id)
      )
        throw new ConflictException(
          "No se puede cancelar un viaje con facturas, pagos o gastos registrados.",
        );
      const now = new Date().toISOString();
      trip.stage = "CANCELADO";
      trip.cancellationReason = input.reason;
      trip.cancelledAt = now;
      trip.blocked = false;
      trip.events.push({
        id: randomUUID(),
        stage: "CANCELADO",
        at: now,
        note: input.reason,
        userName: user.name,
      });
      audit(
        state,
        user,
        "VIAJE_CANCELADO",
        `${trip.code}: ${input.reason}. Recursos liberados: vehículo ${trip.vehicleId}, conductor ${trip.driverId}, arrastre ${trip.trailerId ?? "ninguno"}.`,
      );
      return projectTrip(trip, user);
    });
  }
  async reassign(
    user: User,
    id: string,
    input: z.infer<typeof reassignTripSchema>,
  ) {
    requirePermission(user, "viajes:reasignar");
    return this.store.repository.mutate((state) => {
      const trip = findTrip(state, id);
      ensureNotStarted(trip);
      if (!trip.routeId)
        throw new ConflictException(
          "Este viaje tiene una ruta escrita libremente; requiere revisión antes de reasignar recursos.",
        );
      const before = {
        vehicleId: trip.vehicleId,
        driverId: trip.driverId,
        trailerId: trip.trailerId ?? null,
        companyId: trip.companyId ?? null,
      };
      const next = {
        vehicleId: input.vehicleId ?? trip.vehicleId,
        driverId: input.driverId ?? trip.driverId,
        trailerId:
          input.trailerId === undefined ? trip.trailerId : input.trailerId,
        routeId: trip.routeId,
      };
      if (
        next.vehicleId === trip.vehicleId &&
        next.driverId === trip.driverId &&
        (next.trailerId ?? null) === (trip.trailerId ?? null)
      )
        throw new BadRequestException(
          "Selecciona al menos un recurso diferente.",
        );
      const resources = assignableResources(state, next, id);
      trip.vehicleId = resources.vehicle.id;
      trip.driverId = resources.driver.id;
      trip.trailerId = resources.trailer?.id ?? null;
      trip.companyId = resources.vehicle.companyId;
      const after = {
        vehicleId: trip.vehicleId,
        driverId: trip.driverId,
        trailerId: trip.trailerId,
        companyId: trip.companyId,
      };
      const detail = `${trip.code}: ${JSON.stringify(before)} → ${JSON.stringify(after)}. ${input.reason}`;
      trip.events.push({
        id: randomUUID(),
        stage: "PROGRAMADO",
        at: new Date().toISOString(),
        note: `Recursos reasignados. ${input.reason}`,
        userName: user.name,
      });
      audit(state, user, "VIAJE_REASIGNADO", detail);
      return projectTrip(trip, user);
    });
  }
}
