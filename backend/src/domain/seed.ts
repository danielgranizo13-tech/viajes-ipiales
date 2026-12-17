import { randomUUID } from "node:crypto";
import { hashPassword } from "../modules/auth/password";
import { Accounting, AppState, STAGES, Stage } from "./types";
import { normalizeState } from "./state-migration";

export const blankAccounting = (): Accounting => ({
  currency: "USD",
  freight: 0,
  cost: 0,
  fuel: 0,
  advance: 0,
  invoice: "",
  paid: false,
  closed: false,
});
const day = 86400000;
export async function createInitialState(): Promise<AppState> {
  const state: AppState = {
    schemaVersion: 2,
    vehicles: [],
    drivers: [],
    routes: [],
    trips: [],
    turnRequests: [],
    availabilityCheckIns: [],
    audit: [],
    users: [],
    companies: [],
    trailers: [],
    rolePermissions: [],
    importBatches: [],
    importRecords: [],
    documents: [],
    invoices: [],
    payments: [],
    expenses: [],
    authSessions: [],
    authChallenges: [],
    userSecurity: [],
    tripDrafts: [],
    routeTariffs: [],
    routeRequirements: [],
    operationDetails: [],
    routeWorkbookRows: [],
    importAliases: [],
  };
  const demo = process.env.SEED_DEMO !== "false";
  if (!demo) {
    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (
      !email ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      !password ||
      password.length < 12
    )
      throw new Error(
        "Base vacía: configura BOOTSTRAP_ADMIN_EMAIL y BOOTSTRAP_ADMIN_PASSWORD (mínimo 12 caracteres), o SEED_DEMO=true para datos sintéticos.",
      );
    state.users.push({
      id: randomUUID(),
      name: process.env.BOOTSTRAP_ADMIN_NAME || "Administrador",
      email,
      role: "ADMIN",
      active: true,
      lastLoginAt: null,
      passwordHash: await hashPassword(password),
    });
    return normalizeState(state);
  }
  for (const [name, email, role] of [
    ["Administración demo", "admin@ruta.local", "ADMIN"],
    ["Supervisión demo", "supervisor@ruta.local", "SUPERVISOR"],
    ["Contabilidad demo", "contador@ruta.local", "CONTADOR"],
    ["Gerencia demo", "gerencia@ruta.local", "GERENCIA"],
  ] as const) {
    state.users.push({
      id: randomUUID(),
      name,
      email,
      role,
      active: true,
      lastLoginAt: null,
      passwordHash: await hashPassword("RutaDemo2026!"),
    });
  }
  const names = [
    "Andrés Molina",
    "Camilo Vega",
    "David Torres",
    "Elena Paredes",
    "Felipe Ríos",
    "Gabriel Luna",
    "Hugo Castillo",
    "Isabel Cruz",
    "Javier Romero",
    "Luis Andrade",
    "Mateo Salas",
    "Nicolás León",
  ];
  const companies = [
    "Transportes Andinos (demo)",
    "Logística del Sur (demo)",
    "Carga del Pacífico (demo)",
  ];
  for (let i = 0; i < 12; i++) {
    state.vehicles.push({
      id: randomUUID(),
      plate: `DEMO-${String(i + 1).padStart(3, "0")}`,
      company: companies[i % 3],
      capacity: i % 2 ? 32 : 28,
      blocked: false,
    });
    state.drivers.push({
      id: randomUUID(),
      name: names[i] + " (demo)",
      phone: "000-000-" + String(i + 1).padStart(4, "0"),
      company: companies[i % 3],
    });
  }
  for (let i = 0; i < state.vehicles.length; i++)
    state.vehicles[i].ownerDriverId = state.drivers[i].id;
  state.routes = [
    {
      id: randomUUID(),
      name: "Quito → Ipiales",
      origin: "Quito",
      destination: "Ipiales",
      country: "Colombia",
      cycleDays: 9,
      yellowHours: 48,
    },
    {
      id: randomUUID(),
      name: "Quito → Tumbes",
      origin: "Quito",
      destination: "Tumbes",
      country: "Perú",
      cycleDays: 16,
      yellowHours: 48,
    },
    {
      id: randomUUID(),
      name: "Quito → Lima",
      origin: "Quito",
      destination: "Lima",
      country: "Perú",
      cycleDays: 19,
      yellowHours: 48,
    },
    {
      id: randomUUID(),
      name: "Quito → Piura",
      origin: "Quito",
      destination: "Piura",
      country: "Perú",
      cycleDays: 16,
      yellowHours: 48,
    },
  ];
  const stages: Stage[] = [
    "EN_RUTA",
    "DESCANSO",
    "DESCARGANDO",
    "RETORNANDO",
    "PROGRAMADO",
    "CARGANDO",
    "EN_RUTA",
    "DESCANSO",
    "DISPONIBLE",
  ];
  const offsets = [6, 1, 5, 1.5, 10, 8, -1, -0.5, -2];
  const now = Date.now();
  for (let i = 0; i < 9; i++) {
    const route = state.routes[i % 4];
    const start = now + (offsets[i] - route.cycleDays) * day;
    const stage = stages[i];
    const events = STAGES.slice(0, STAGES.indexOf(stage) + 1).map((s, j) => ({
      id: randomUUID(),
      stage: s,
      at: new Date(
        start + (j * (now - start)) / (STAGES.indexOf(stage) + 1),
      ).toISOString(),
      note: "Registro sintético para probar el sistema.",
      userName: "Supervisión demo",
    }));
    state.trips.push({
      id: randomUUID(),
      code: `VJ-${new Date(now).getFullYear()}-${String(i + 1).padStart(4, "0")}`,
      vehicleId: state.vehicles[i].id,
      driverId: state.drivers[i].id,
      routeId: route.id,
      departureAt: new Date(start).toISOString(),
      estimatedAvailableAt: new Date(now + offsets[i] * day).toISOString(),
      stage,
      cargo: ["Productos alimenticios", "Carga general", "Material de empaque"][
        i % 3
      ],
      client: `Cliente demostrativo ${i + 1}`,
      blocked: i === 6,
      events,
      accounting: {
        freight: 2200 + i * 280,
        cost: 1700 + i * 190,
        fuel: 160 + i * 10,
        advance: 300,
        invoice: i % 3 === 0 ? `DEMO-F-${100 + i}` : "",
        paid: false,
        closed: false,
      },
    });
    if (i === 6) state.vehicles[i].blocked = true;
  }
  state.audit.push({
    id: randomUUID(),
    at: new Date(now).toISOString(),
    userName: "Sistema",
    action: "DEMO_INICIALIZADA",
    detail:
      "Se crearon exclusivamente datos sintéticos. No se importaron archivos Excel.",
  });
  return normalizeState(state);
}
