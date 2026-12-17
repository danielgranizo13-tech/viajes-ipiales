import {
  test,
  expect,
  type Page,
  type TestInfo,
  type Locator,
} from "@playwright/test";
import ExcelJS from "exceljs";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const captures = fileURLToPath(
  new URL("../../docs/capturas/", import.meta.url),
);
async function login(page: Page) {
  await page.goto("/");
  await page
    .getByLabel("Correo electrónico", { exact: true })
    .fill("admin@ruta.local");
  await page.getByLabel("Contraseña", { exact: true }).fill("RutaDemo2026!");
  await page.getByRole("button", { name: "Ingresar a la plataforma" }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
    /Iniciar sesión/,
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean(sessionStorage.getItem("transporteops.session")),
      ),
    )
    .toBe(true);
}
async function api(page: Page, path: string, method = "GET", body?: unknown) {
  const token = await page.evaluate(() =>
    sessionStorage.getItem("transporteops.session"),
  );
  const response = await page.request.fetch(`/api${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    ...(body === undefined ? {} : { data: body }),
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(
    true,
  );
  return response.status() === 204 ? null : response.json();
}
async function commit(
  page: Page,
  endpoint: string,
  button: Locator,
  method = "POST",
) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith(`/api${endpoint}`) &&
        response.request().method() === method,
    ),
    button.click(),
  ]);
  expect(response.ok(), `${method} ${endpoint}: ${await response.text()}`).toBe(
    true,
  );
  return response.json();
}
async function capture(page: Page, name: string, info: TestInfo) {
  await mkdir(captures, { recursive: true });
  await expect(page.locator("main")).toBeVisible();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect
    .poll(() => page.evaluate(() => window.innerWidth))
    .toBe(page.viewportSize()!.width);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await page.screenshot({
    path: `${captures}/system-ui-${name}-${info.project.name}.png`,
    fullPage: true,
    animations: "disabled",
  });
}
function catalog(page: Page, name: string) {
  return page
    .getByRole("group", { name: "Seleccionar catálogo" })
    .getByRole("button", { name: new RegExp(name) });
}
async function expectModalFits(page: Page) {
  const dialog = page.getByRole("dialog");
  await expect
    .poll(() =>
      dialog.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const viewport = window.visualViewport;
        const left = viewport?.offsetLeft ?? 0,
          top = viewport?.offsetTop ?? 0;
        return (
          bounds.left - left >= -1 &&
          bounds.top - top >= -1 &&
          bounds.right - left <= (viewport?.width ?? innerWidth) + 1 &&
          bounds.bottom - top <= (viewport?.height ?? innerHeight) + 1
        );
      }),
    )
    .toBe(true);
}
async function blankTrip(page: Page, suffix: string) {
  const companies = await api(page, "/companies"),
    routes = await api(page, "/routes");
  const company = companies.find((entry: { active: boolean }) => entry.active);
  const vehicle = await api(page, "/vehicles", "POST", {
    plate: `LED-${suffix}`,
    capacity: 30,
    companyId: company.id,
  });
  const driver = await api(page, "/drivers", "POST", {
    name: `Conductor contable QA ${suffix}`,
    phone: "0991234567",
    companyId: company.id,
  });
  return api(page, "/trips", "POST", {
    vehicleId: vehicle.id,
    driverId: driver.id,
    routeId: routes[0].id,
    departureAt: new Date(Date.now() + 3600000).toISOString(),
    cargo: "Carga sintética de QA",
    client: `Cliente QA ${suffix}`,
  });
}
test.beforeEach(async ({ page }) => {
  await login(page);
});
test.afterEach(async ({ page }) => {
  if (
    await page
      .evaluate(() => Boolean(sessionStorage.getItem("transporteops.session")))
      .catch(() => false)
  )
    await api(page, "/auth/logout", "POST");
});

test("nuevas pantallas: agenda, importación, liquidación, tarifas e indicadores", async ({ page }, info) => {
  await page.goto("/agenda");
  await expect(page.getByRole("heading", { name: "Agenda de flota y despachos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cronograma de retorno y disponibilidad" })).toBeVisible();
  const draftForm = page.locator("#agenda-draft-form");
  await draftForm.getByLabel("Cliente", { exact: true }).fill(`Cliente agenda QA ${info.project.name}`);
  await draftForm.getByLabel("Carga", { exact: true }).fill("Carga sintética de QA");
  await commit(page, "/trips/drafts", draftForm.getByRole("button", { name: "Guardar borrador" }));
  await expect(page.getByText(`Cliente agenda QA ${info.project.name}`)).toBeVisible();
  await capture(page, "agenda", info);

  await page.goto("/importacion/equivalencias");
  await expect(page.getByRole("heading", { name: "Equivalencias de rutas" })).toBeVisible();
  await capture(page, "equivalencias", info);

  await page.goto("/liquidacion");
  await expect(page.getByRole("heading", { name: "Contabilidad y liquidación" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Movimientos registrados" })).toBeVisible();
  await capture(page, "liquidacion", info);

  await page.goto("/tarifas");
  await expect(page.getByRole("heading", { name: "Tarifas y requisitos por ruta" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Matriz de tarifas" })).toBeVisible();
  await capture(page, "tarifas", info);

  await page.goto("/indicadores");
  await expect(page.getByRole("heading", { name: "Indicadores operativos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Desempeño por ruta" })).toBeVisible();
  await capture(page, "indicadores", info);
});

test("catálogos y viaje programado: altas, edición, reasignación y cancelación", async ({
  page,
}, info) => {
  const suffix = info.project.name === "desktop" ? "DESK" : "MOV";
  const companyName = `Operadora QA ${suffix}`;
  await page.goto("/maestros");
  await catalog(page, "Empresas").click();
  await page
    .getByRole("button", { name: "Nueva empresa", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Nombre de la empresa", { exact: true })
    .fill(companyName);
  const company = await commit(
    page,
    "/companies",
    dialog.getByRole("button", { name: "Crear registro" }),
  );
  await expect(dialog).not.toBeVisible();
  await catalog(page, "Vehículos y conductores").click();
  await page
    .getByRole("button", { name: "Registrar vehículo y conductor", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Placa", { exact: true }).fill(`QA-${suffix}`);
  await expect(dialog.getByLabel(/Capacidad/)).toHaveCount(0);
  await dialog.getByLabel(/^Empresa/).selectOption(company.id);
  await dialog.getByLabel("Nombre completo").fill("Conductor QA " + suffix);
  await dialog.getByLabel("Teléfono", { exact: true }).fill("0991234567");
  const { vehicle, driver } = await commit(
    page,
    "/vehicles/with-driver",
    dialog.getByRole("button", { name: "Crear registro" }),
  );
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: `Ver vehículo QA-${suffix}`, exact: true })
    .click();
  await page
    .getByRole("button", { name: "Editar vehículo", exact: true })
    .click();
  const form = page.getByRole("form", { name: "Editar vehículo", exact: true });
  await form.getByLabel("Placa", { exact: true }).fill("QB-" + suffix);
  await commit(
    page,
    `/vehicles/${vehicle.id}`,
    form.getByRole("button", { name: "Guardar cambios" }),
    "PATCH",
  );
  await expect(form).not.toBeVisible();
  await catalog(page, "Arrastres").click();
  await page
    .locator(".page-heading")
    .getByRole("button", { name: "Nuevo arrastre", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Placa", { exact: true }).fill(`REM-${suffix}`);
  await expect(dialog.getByLabel(/Capacidad/)).toHaveCount(0);
  await dialog.getByLabel(/^Empresa/).selectOption(company.id);
  const trailer = await commit(
    page,
    "/trailers",
    dialog.getByRole("button", { name: "Crear registro" }),
  );
  await expect(dialog).not.toBeVisible();
  await capture(page, "maestros", info);
  await page.goto("/viajes");
  await expect(page.locator(".ops-trips-table tbody tr").first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.innerWidth))
    .toBe(page.viewportSize()!.width);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(page.viewportSize()!.width);
  await page.goto("/viajes?nuevo=1");
  dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expectModalFits(page);
  await expect
    .poll(() => page.evaluate(() => window.innerWidth))
    .toBe(page.viewportSize()!.width);
  await dialog.getByRole("button", { name: "Cerrar diálogo" }).click();
  await expect(dialog).not.toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.innerWidth))
    .toBe(page.viewportSize()!.width);
  await page
    .locator(".page-heading")
    .getByRole("button", { name: "Reservar viaje", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expectModalFits(page);
  await expect
    .poll(() => page.evaluate(() => window.innerWidth))
    .toBe(page.viewportSize()!.width);
  const routes = await api(page, "/routes");
  await dialog
    .getByRole("combobox", { name: "Ruta *", exact: true })
    .selectOption(routes[0].id);
  await dialog.getByLabel(/^Vehículo disponible/).selectOption(vehicle.id);
  await expect(dialog.getByLabel("Conductor propietario", { exact: true })).toHaveValue(driver.name);
  await expect(dialog.getByLabel(/^Vehículo disponible/).locator("option:checked")).toContainText(driver.name);
  await dialog.getByLabel(/^Arrastre \(opcional\)/).selectOption(trailer.id);
  await dialog
    .getByLabel("Cliente *", { exact: true })
    .fill(`Cliente UI QA ${suffix}`);
  await dialog
    .getByLabel("Descripción de la carga *", { exact: true })
    .fill("Prueba de carga sintética sin operación real");
  const trip = await commit(
    page,
    "/trips",
    dialog.getByRole("button", { name: "Crear y reservar viaje" }),
  );
  await page.goto(`/seguimiento/${trip.id}`);
  await page.getByRole("button", { name: "Reasignar recursos" }).click();
  dialog = page.getByRole("dialog");
  const availableVehicles = await api(page, "/vehicles");
  const replacement = availableVehicles.find(
    (item: { plate: string }) => item.plate === "DEMO-010",
  );
  await dialog
    .getByLabel("Vehículo para el viaje")
    .selectOption(replacement.id);
  await dialog
    .getByLabel("Motivo de reasignación")
    .fill("Cambio de unidad en prueba aislada");
  await dialog.getByRole("checkbox").check();
  await commit(
    page,
    `/trips/${trip.id}/reassign`,
    dialog.getByRole("button", { name: "Confirmar reasignación" }),
  );
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "Cancelar viaje", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Motivo de cancelación")
    .fill("Cancelación de prueba sin carga real");
  await dialog.getByRole("checkbox").check();
  await commit(
    page,
    `/trips/${trip.id}/cancel`,
    dialog.getByRole("button", { name: "Confirmar cancelación" }),
  );
  await expect(
    page.getByRole("heading", { name: "Viaje cancelado" }),
  ).toBeVisible();
  const stored = (await api(page, "/trips")).find(
    (item: { id: string }) => item.id === trip.id,
  );
  expect(stored.stage).toBe("CANCELADO");
  expect(stored.vehicleId).toBe(replacement.id);
  await capture(page, "viaje-cancelado", info);
});

test("detalle contable: factura, cobro, gasto y conciliación", async ({
  page,
}, info) => {
  const suffix = info.project.name === "desktop" ? "DESK" : "MOV";
  const trip = await blankTrip(page, suffix);
  await page.goto(`/contabilidad/${trip.id}`);
  await page
    .getByRole("button", { name: "Agregar factura", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Número de factura").fill(`QA-F-${suffix}`);
  await dialog.getByLabel("Importe (USD)", { exact: true }).fill("1500");
  await commit(
    page,
    `/accounting/trips/${trip.id}/invoices`,
    dialog.getByRole("button", { name: "Registrar factura", exact: true }),
  );
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "Registrar cobro", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Importe (USD)", { exact: true }).fill("400");
  await dialog
    .getByLabel("Referencia del comprobante")
    .fill(`QA-COBRO-${suffix}`);
  await commit(
    page,
    `/accounting/trips/${trip.id}/payments`,
    dialog.getByRole("button", {
      name: "Registrar cobro parcial",
      exact: true,
    }),
  );
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "Registrar gasto", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Categoría del gasto").selectOption("COMBUSTIBLE");
  await dialog.getByLabel("Importe (USD)", { exact: true }).fill("120");
  await dialog
    .getByLabel("Referencia del comprobante")
    .fill(`QA-GASTO-${suffix}`);
  await commit(
    page,
    `/accounting/trips/${trip.id}/expenses`,
    dialog.getByRole("button", { name: "Registrar gasto", exact: true }),
  );
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: `Conciliar QA-COBRO-${suffix}`, exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Motivo", { exact: true })
    .fill("Comprobante sintético revisado en QA");
  await dialog.getByRole("button", { name: "Confirmar conciliación" }).click();
  await expect(dialog).not.toBeVisible();
  const ledger = await api(page, `/accounting/trips/${trip.id}/ledger`);
  expect(ledger.payments[0].reconciled).toBe(true);
  expect(ledger.invoices).toHaveLength(1);
  expect(ledger.expenses).toHaveLength(1);
  expect(ledger.totals.pending).toBe(1100);
  await capture(page, "contabilidad-detalle", info);
});

test("resumen previo: acceso a movimientos y conservación de saldos", async ({
  page,
}, info) => {
  const suffix = info.project.name === "desktop" ? "SAL-DESK" : "SAL-MOV";
  const trip = await blankTrip(page, suffix);
  const summary = {
    currency: "USD",
    freight: 1500,
    cost: 200,
    fuel: 100,
    advance: 75,
    invoice: `QA-${suffix}`,
    paid: false,
    closed: false,
  };
  await api(page, `/trips/${trip.id}/accounting`, "PATCH", summary);
  const before = await api(page, `/accounting/trips/${trip.id}/ledger`);
  expect(before.detailed).toBe(false);
  expect(before.accounting).toMatchObject(summary);

  await page.goto("/contabilidad");
  await page.getByLabel("Buscar viaje contable").fill(trip.code);
  await page.getByRole("button", { name: new RegExp(trip.code) }).click();
  const detailLink = page.getByRole("link", {
    name: "Ver facturas, cobros y gastos",
    exact: true,
  });
  await expect(detailLink).toHaveAttribute("href", `/contabilidad/${trip.id}`);
  await detailLink.click();
  await expect(
    page.getByRole("heading", { name: trip.code, exact: true }),
  ).toBeVisible();
  const movementNames = [
    "Agregar factura",
    "Registrar cobro",
    "Registrar gasto",
  ];
  for (const name of movementNames) {
    const button = page.getByRole("button", { name, exact: true });
    await expect(button).toBeVisible();
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute(
      "aria-describedby",
      "ledger-movement-requirement",
    );
  }
  await expect(page.locator("#ledger-movement-requirement")).toContainText(
    "Primero conserva los saldos del resumen",
  );
  await capture(page, "contabilidad-saldos", info);

  await page
    .getByRole("button", {
      name: "Conservar saldos e iniciar detalle",
      exact: true,
    })
    .click();
  let dialog = page.getByRole("dialog");
  await expectModalFits(page);
  await dialog
    .getByLabel("Motivo", { exact: true })
    .fill(
      "Consolidación de saldos sintéticos para verificar acceso a movimientos",
    );
  await dialog
    .getByRole("checkbox", {
      name: /Revisé el resumen y autorizo conservar estos saldos/,
    })
    .check();
  await commit(
    page,
    `/accounting/trips/${trip.id}/ledger/initialize`,
    dialog.getByRole("button", {
      name: "Conservar saldos e iniciar detalle",
      exact: true,
    }),
  );
  await expect(dialog).not.toBeVisible();
  for (const name of movementNames)
    await expect(page.getByRole("button", { name, exact: true })).toBeEnabled();

  const initialized = await api(page, `/accounting/trips/${trip.id}/ledger`);
  expect(initialized.detailed).toBe(true);
  expect(initialized.accounting).toMatchObject(summary);
  expect(initialized.invoices).toHaveLength(1);
  expect(initialized.invoices[0]).toMatchObject({
    number: summary.invoice,
    total: summary.freight,
    currency: summary.currency,
  });
  expect(initialized.payments).toHaveLength(0);
  expect(initialized.expenses).toHaveLength(2);
  expect(initialized.expenses).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ category: "TRANSPORTE", amount: 200 }),
      expect.objectContaining({ category: "COMBUSTIBLE", amount: 100 }),
    ]),
  );
  expect(initialized.totals).toMatchObject({
    invoiced: 1500,
    collected: 0,
    pending: 1500,
    expenses: 300,
  });

  await page
    .getByRole("button", { name: "Agregar factura", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Registrar factura", exact: true }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Número de factura")).toBeVisible();
  await expectModalFits(page);
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(
    (await api(page, `/accounting/trips/${trip.id}/ledger`)).invoices,
  ).toHaveLength(1);
});

test("importación XLSX y detalle histórico guardado", async ({
  page,
}, info) => {
  const suffix = info.project.name === "desktop" ? "DESK" : "MOV";
  const workbook = new ExcelJS.Workbook(),
    sheet = workbook.addWorksheet("Historico QA");
  sheet.addRow([
    "FECHA",
    "CONDUCTOR",
    "PLACA",
    "EMPRESA",
    "RUTA",
    "CARGA",
    "CLIENTE",
  ]);
  sheet.addRow([
    new Date("2026-01-10T15:00:00Z"),
    `Histórico QA ${suffix}`,
    `HIS-${suffix}`,
    `Empresa histórica ${suffix}`,
    "Quito → Ipiales",
    "Carga histórica sintética",
    "Cliente QA",
  ]);
  await page.goto("/importacion");
  await page.getByLabel(/^Archivo Excel/).setInputFiles({
    name: `historico-qa-${suffix}.xlsx`,
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
  });
  const preview = await commit(
    page,
    "/import/preview",
    page.getByRole("button", { name: "Validar archivo", exact: true }),
  );
  expect(preview.summary.valid).toBe(1);
  const row = page.getByRole("checkbox", {
    name: "Importar fila 2",
    exact: true,
  });
  await row.check();
  await page
    .getByLabel("Motivo de la importación")
    .fill("Verificación de importación histórica con archivo sintético");
  await page
    .getByRole("checkbox", { name: /Entiendo que estos datos son históricos/ })
    .check();
  await page
    .getByRole("checkbox", {
      name: /Entiendo que los vehículos, conductores y arrastres nuevos/,
    })
    .check();
  await commit(
    page,
    "/import/confirm",
    page.getByRole("button", {
      name: "Importar 1 filas seleccionadas",
      exact: true,
    }),
  );
  await page.goto(`/importacion/${preview.batchId}`);
  await expect(
    page.getByRole("heading", {
      name: `historico-qa-${suffix}.xlsx`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText("Guardada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver origen de fila 2" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    `Histórico QA ${suffix}`,
  );
  await page.getByRole("button", { name: "Cerrar diálogo" }).click();
  const batch = await api(page, `/import/${preview.batchId}`);
  expect(batch.records).toHaveLength(1);
  const historical = (await api(page, "/trips")).find(
    (trip: { id: string }) => trip.id === batch.records[0].tripId,
  );
  expect(historical.stage).toBe("HISTORICO");
  await capture(page, "importacion-historial", info);
});

test("seguridad en consulta y presentación adaptable", async ({
  page,
}, info) => {
  await page.goto("/seguridad");
  await expect(
    page.getByRole("heading", { name: "Seguridad de la cuenta", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Esta sesión", { exact: true })).toBeVisible();
  await expect(page.getByText("Sin activar", { exact: true })).toBeVisible();
  const security = await api(page, "/auth/security");
  expect(security.totpEnabled).toBe(false);
  await capture(page, "seguridad", info);
});
