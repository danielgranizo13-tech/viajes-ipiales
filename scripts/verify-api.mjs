import assert from "node:assert/strict";

// This verification adds clearly identified synthetic records to a DEMO store only.
const base = process.env.TEST_API_URL || "http://127.0.0.1:3001/api";
let checks = 0;
async function request(path, token, method = "GET", body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data };
}
function check(condition, label) {
  assert.ok(condition, label);
  console.log(`OK ${++checks}: ${label}`);
}
async function login(email) {
  const result = await request("/auth/login", null, "POST", {
    email,
    password: "RutaDemo2026!",
  });
  assert.ok(result.data.token, `Inicio de sesión ${email}`);
  return result.data.token;
}

const health = await request("/health");
check(health.status === 200, "Servicio disponible");
check(
  (await request("/dashboard")).status === 401,
  "Rechaza acceso sin sesión",
);
const admin = await login("admin@ruta.local");
const supervisor = await login("supervisor@ruta.local");
const contador = await login("contador@ruta.local");
const gerencia = await login("gerencia@ruta.local");
const dashboard = (await request("/dashboard", admin)).data;
assert.equal(
  dashboard.meta.demo,
  true,
  "Este script sólo puede modificar un almacén de demostración",
);
check((await request("/bootstrap", admin)).status === 410, "Bootstrap retirado no expone datos generales");
const supervisorTrips = (await request("/trips", supervisor)).data;
check(
  (await request("/users", supervisor)).status === 403 &&
    supervisorTrips.every((t) => !("accounting" in t)),
  "Supervisor sin usuarios ni contabilidad",
);
check((await request("/companies", supervisor)).status === 200 && (await request("/trailers", supervisor)).status === 200, "Supervisor consulta empresas y arrastres");
const management = (await request("/dashboard", gerencia)).data;
check(Boolean(management.views.ejecutivo) && !management.views.operativo, "Gerencia recibe su resumen ejecutivo");
check((await request("/vehicles", gerencia, "POST", {})).status === 403, "Gerencia conserva acceso de lectura");
const routes = (await request("/routes", admin)).data;
check(
  (await request("/reports/export", supervisor)).status === 403,
  "Supervisor no exporta finanzas",
);
check(
  (
    await request("/vehicles", supervisor, "POST", {
      plate: "DENEGADO",
      company: "Prueba",
      capacity: 28,
    })
  ).status === 403,
  "Supervisor no administra vehículos",
);
check(
  (await request("/trips", contador, "POST", {})).status === 403,
  "Contador no crea viajes",
);

const suffix = Date.now().toString(36).toUpperCase();
const vehicle = await request("/vehicles", admin, "POST", {
  plate: `QA-${suffix}`,
  company: "Verificación automatizada (demo)",
  capacity: 28,
});
check(vehicle.status === 201, "Crea vehículo de prueba");
const driver = await request("/drivers", admin, "POST", {
  name: `Prueba ${suffix} (demo)`,
  phone: "000-000-0000",
  company: "Verificación automatizada (demo)",
});
check(driver.status === 201, "Crea conductor de prueba");
const tripBody = {
  vehicleId: vehicle.data.id,
  driverId: driver.data.id,
  routeId: routes.find(route => route.active !== false).id,
  departureAt: new Date().toISOString(),
  cargo: "Prueba automatizada, sin carga real",
  client: "Control de calidad (demo)",
};
const concurrent = await Promise.all([
  request("/trips", supervisor, "POST", tripBody),
  request("/trips", supervisor, "POST", tripBody),
]);
check(
  concurrent
    .map((r) => r.status)
    .sort()
    .join(",") === "201,409",
  "Sólo una asignación concurrente puede ganar",
);
const trip = concurrent.find((r) => r.status === 201).data;
check(
  !("accounting" in trip),
  "Crear viaje como supervisor conserva confidencialidad contable",
);
check(
  (
    await request(`/trips/${trip.id}/events`, contador, "POST", {
      stage: "CARGANDO",
      note: "No autorizado",
    })
  ).status === 403,
  "Contador no registra eventos",
);
check(
  (
    await request(`/trips/${trip.id}/events`, supervisor, "POST", {
      stage: "DISPONIBLE",
      note: "Salto inválido",
    })
  ).status === 409,
  "No permite liberar sin cumplir etapas",
);
check(
  (
    await request(`/trips/${trip.id}/accounting`, contador, "PATCH", {
      freight: -10,
    })
  ).status === 400,
  "Rechaza valores monetarios negativos",
);
check(
  (
    await request(`/trips/${trip.id}/accounting`, contador, "PATCH", {
      closed: true,
    })
  ).status === 400,
  "No cierra contabilidad sin factura",
);
check(
  (
    await request(`/trips/${trip.id}/events`, supervisor, "POST", {
      stage: "CARGANDO",
      note: "Inicio de carga (prueba)",
    })
  ).status === 201,
  "Registra inicio del ciclo",
);
const initial = (await request("/trips", supervisor)).data.find(
  (t) => t.id === trip.id,
).estimatedAvailableAt;
for (const stage of ["EN_RUTA", "DESCARGANDO", "RETORNANDO", "DESCANSO"]) {
  const result = await request(`/trips/${trip.id}/events`, supervisor, "POST", {
    stage,
    note: "Confirmación sintética de prueba automatizada",
  });
  check(
    result.status === 201 && result.data.estimatedAvailableAt === initial,
    `${stage}: avanza sin inventar nuevas duraciones`,
  );
}
const forecast = new Date(Date.now() + 2 * 3600000).toISOString();
check(
  (
    await request(`/trips/${trip.id}/estimate`, supervisor, "PATCH", {
      estimatedAvailableAt: forecast,
      note: "Ajuste de pronóstico de prueba",
    })
  ).status === 200,
  "Permite ajustar pronóstico con motivo",
);
const near = (await request("/availability", supervisor)).data.find(
  (v) => v.vehicle.id === vehicle.data.id,
);
check(
  near.color === "amarillo",
  "Ventana de disponibilidad próxima produce amarillo",
);
check(
  (
    await request(`/trips/${trip.id}/incident`, supervisor, "POST", {
      blocked: true,
      note: "Bloqueo de prueba",
    })
  ).status === 201,
  "Registra bloqueo",
);
check(
  (
    await request(`/trips/${trip.id}/events`, supervisor, "POST", {
      stage: "DISPONIBLE",
      note: "Liberación inválida",
    })
  ).status === 409,
  "El bloqueo impide liberar",
);
await request(`/trips/${trip.id}/incident`, supervisor, "POST", {
  blocked: false,
  note: "Resolución de prueba",
});
check(
  (
    await request(`/trips/${trip.id}/events`, supervisor, "POST", {
      stage: "DISPONIBLE",
      note: "Descanso confirmado en prueba sintética",
    })
  ).status === 201,
  "Libera mediante confirmación explícita",
);
const available = (await request("/availability", supervisor)).data.find(
  (v) => v.vehicle.id === vehicle.data.id,
);
check(available.color === "verde", "Confirmación produce verde");
check(
  (
    await request(`/trips/${trip.id}/accounting`, contador, "PATCH", {
      freight: 1500,
      cost: 1100,
      fuel: 100,
      advance: 300,
      invoice: `QA-${suffix}`,
      closed: true,
    })
  ).status === 200,
  "Cierra contabilidad válida",
);
check(
  (
    await request(`/trips/${trip.id}/accounting`, contador, "PATCH", {
      freight: 1600,
    })
  ).status === 409,
  "Protege registro cerrado",
);
check(
  (
    await request(`/trips/${trip.id}/reopen-accounting`, contador, "POST", {
      note: "No autorizado",
    })
  ).status === 403,
  "Reapertura reservada al administrador",
);
check(
  (
    await request(`/trips/${trip.id}/reopen-accounting`, admin, "POST", {
      note: "Corrección de prueba autorizada",
    })
  ).status === 201,
  "Administrador reabre con motivo",
);
check(
  (await request("/audit", supervisor)).status === 403,
  "Supervisor no accede a auditoría administrativa",
);
const csv = await request("/reports/export", contador);
check(
  csv.status === 200 && csv.data.includes(trip.code),
  "Exportación contiene el viaje verificado",
);
console.log(
  `\n${checks} comprobaciones correctas. Almacén: ${health.data.storage}. Viaje sintético: ${trip.code}.`,
);
for (const token of [admin, supervisor, contador, gerencia]) await request("/auth/logout", token, "POST");
