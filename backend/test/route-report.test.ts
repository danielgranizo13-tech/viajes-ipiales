import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { createInitialState } from "../src/domain/seed";
import type { AppState, User } from "../src/domain/types";
import type { StoreService } from "../src/database/store.service";
import { ReportesService } from "../src/modules/reportes/reportes.service";
import { RouteReportService } from "../src/modules/reportes/route-report.service";
import { createTripInState } from "../src/modules/viajes/viajes.service";
import { workbookFields } from "../src/modules/reportes/workbook-fields";

test("la ficha de origen conserva vacíos, ceros y referencias, y sus cambios llegan al filtro de Excel", async () => {
  const state = await createInitialState();
  const fields=workbookFields("PERU",{"FECHA":"2026-01-08","MES":null,"VEHICULO":"ABC-123","CPI":"000012","FLETE ":0,"PAGO DE FLETE ":null,"PLANILLA":"solo Ipiales"});
  state.routeWorkbookRows.push({id:"xlsx:test:Hoja1:2",tipo:"PERU",rowNumber:2,fields,overrides:{}});
  const store={repository:{read:async()=>state,mutate:async (op:(s:AppState)=>unknown)=>op(state)}} as unknown as StoreService;
  const service=new RouteReportService(store);
  const user={name:"Prueba",id:"prueba",role:"ADMIN",permisos:["informes_ruta:leer","informes_ruta:editar","informes_ruta:exportar"]} as User;
  const original=(await service.get(user,"xlsx:test:Hoja1:2")).fields;
  assert.equal(original.mes,"");assert.equal(original.pagoFlete,"");assert.equal(original.flete,0);assert.equal(original.cpi,"000012");assert.equal(original.planilla,undefined);
  await service.save(user,"xlsx:test:Hoja1:2",{fields:{fecha:original.fecha,pagoFlete:200}});
  assert.equal(fields.pagoFlete,"");
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(await service.excel(user,{tipo:"PERU"}));
  const sheet=wb.worksheets[0];
  assert.equal(sheet.getCell(2,sheet.getRow(1).values.indexOf("PAGO DE FLETE ")).value,200);
  assert.equal(sheet.autoFilter,`A1:J${sheet.rowCount}`);
});

test("fichas Ipiales/Perú y Excel único filtrable", async () => {
  const state = await createInitialState();
  const store = { repository: {
    read: async () => state,
    mutate: async <T>(operation: (value: AppState) => T) => operation(state),
  } } as unknown as StoreService;
  const service = new RouteReportService(store);
  const admin: User = { id: "admin", name: "Admin", email: "admin@test.local", role: "ADMIN",
    permisos: ["informes_ruta:leer", "informes_ruta:editar", "informes_ruta:exportar"] };
  const ipiales = state.trips.find((trip) => state.routes.find((route) => route.id === trip.routeId)?.country === "Colombia")!;
  const peru = state.trips.find((trip) => state.routes.find((route) => route.id === trip.routeId)?.country === "Perú")!;
  const baseIpiales = (await service.get(admin, ipiales.id)).fields;
  const basePeru = (await service.get(admin, peru.id)).fields;
  assert.equal((await service.get(admin, ipiales.id)).tipo, "IPIALES");
  assert.equal((await service.get(admin, peru.id)).tipo, "PERU");
  await service.save(admin, ipiales.id, { fields: { fecha: baseIpiales.fecha, planilla: "0010033890", flete: 750, descargueMonto: 20, standBy: 30 } });
  await service.save(admin, peru.id, { fields: { fecha: basePeru.fecha, cpi: "000123", flete: 892, pagoFlete: 800 } });
  assert.equal((await service.get(admin, ipiales.id)).fields.cxcTci, 800);
  await assert.rejects(() => service.save(admin, peru.id, { fields: { fecha: basePeru.fecha, planilla: "no corresponde" } }));
  const accountant: User = { ...admin, role: "CONTADOR", permisos: ["reportes:leer", "reportes:exportar"] };
  await assert.rejects(() => service.list(accountant, { tipo: "todos" }));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await service.excel(admin, { tipo: "todos" }));
  const sheet = workbook.worksheets[0];
  assert.deepEqual(workbook.worksheets.map((tab) => tab.name), ["Informe Ipiales Perú", "Ipiales", "Perú"]);
  assert.equal(workbook.getWorksheet("Ipiales")!.getCell("D3").value, "PLACA");
  assert.equal(workbook.getWorksheet("Perú")!.getCell("C1").value, "RUTA");
  assert.equal(workbook.getWorksheet("Perú")!.getCell("F1").value, "VEHICULO");
  assert.equal(sheet.getCell("A1").value, "País");
  assert.ok(sheet.autoFilter);
  const planillaColumn = sheet.getRow(1).values.indexOf("Planilla");
  const cpiColumn = sheet.getRow(1).values.indexOf("CPI");
  const cxcColumn = sheet.getRow(1).values.indexOf("CxC - TCI");
  const ipialesRow = sheet.getRows(2, sheet.rowCount - 1)!.find((row) => row.getCell(2).value === ipiales.code)!;
  const peruRow = sheet.getRows(2, sheet.rowCount - 1)!.find((row) => row.getCell(2).value === peru.code)!;
  assert.equal(ipialesRow.getCell(1).value, "Colombia");
  assert.equal(ipialesRow.getCell(planillaColumn).value, "0010033890");
  assert.equal(ipialesRow.getCell(cxcColumn).value, 800);
  assert.equal(ipialesRow.getCell(cpiColumn).value, "");
  assert.equal(peruRow.getCell(1).value, "Perú");
  assert.equal(peruRow.getCell(cpiColumn).value, "000123");
  assert.equal(peruRow.getCell(planillaColumn).value, "");
  const peruOnly = new ExcelJS.Workbook();
  await peruOnly.xlsx.load(await service.excel(admin, { tipo: "PERU" }));
  assert.deepEqual(peruOnly.worksheets.map((tab) => tab.name), ["Perú"]);
  assert.equal(peruOnly.worksheets[0].rowCount, 1 + state.trips.filter((trip) => state.routes.find((route) => route.id === trip.routeId)?.country === "Perú").length);
});

test("el alta guarda únicamente los datos del destino y los incorpora al Excel", async () => {
  const state = await createInitialState();
  state.trips = [];
  const store = { repository: { read: async () => state } } as unknown as StoreService;
  const service = new RouteReportService(store);
  const user = { role: "ADMIN", id: "qa", name: "QA", permisos: ["informes_ruta:editar", "informes_ruta:exportar"] } as User;
  for (const [index, country] of ["Colombia", "Perú"].entries()) {
    const route = state.routes.find((item) => item.country === country)!;
    const input = { vehicleId: state.vehicles[index].id, driverId: state.drivers[index].id,
      routeId: route.id, departureAt: new Date().toISOString(), client: "Cliente", cargo: "Producto" };
    const reference = country === "Perú" ? "cpi" : "planilla";
    const extra = country === "Perú" ? "planilla" : "cpi";
    assert.throws(() => createTripInState(state, user, { ...input, reportFields: { [extra]: "incorrecto" } }));
    const trip = createTripInState(state, user, { ...input, reportFields: { [reference]: "000123", flete: 12.34 } });
    assert.equal("reportFields" in trip, false);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await service.excel(user, { tipo: "todos" }));
    const sheet = book.worksheets[0];
    const row = sheet.getRows(2, sheet.rowCount - 1)!.find((r) => r.getCell(2).value === trip.code)!;
    const value = (label: string) => row.getCell(sheet.getRow(1).values.indexOf(label)).value;
    assert.equal(value(country === "Perú" ? "CPI" : "Planilla"), "000123");
    assert.equal(value(country === "Perú" ? "Planilla" : "CPI"), "");
    assert.equal(value("Flete"), 12.34);
    assert.equal(value(country === "Perú" ? "Producto" : "Detalle"), "Producto");
  }
});

test("contabilidad y transportistas separan países y conservan permisos al combinar descargas", async () => {
  const state = await createInitialState();
  const store = { repository: { read: async () => state } } as unknown as StoreService;
  const reports = new RouteReportService(store);
  const accounting = new ReportesService(store);
  const user = { role: "ADMIN", permisos: ["informes_ruta:leer", "informes_ruta:exportar", "reportes:exportar"] } as User;
  const limited = { ...user, permisos: ["reportes:exportar"] } as User;
  for (const country of ["Colombia", "Perú"] as const) {
    const rows = await reports.carriers(user, country);
    assert.ok(rows.length);
    assert.ok(rows.every(row => row.country === country));
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await reports.carrierExcel(user, country));
    assert.deepEqual(book.worksheets.map(sheet => sheet.name), [country === "Perú" ? "Perú" : "Ipiales"]);
    assert.equal(book.worksheets[0].rowCount, rows.length + (country === "Perú" ? 1 : 3));
    const finance = new ExcelJS.Workbook();
    await finance.xlsx.load(await accounting.excel(user, { country, status: "todos" }, true));
    assert.deepEqual(finance.worksheets.map(sheet => sheet.name), [country === "Perú" ? "Perú" : "Ipiales"]);
    const sheet = finance.worksheets[0];
    assert.equal(sheet.getCell(country === "Perú" ? "A1" : "A3").value, "FECHA");
  }
  const combined = new ExcelJS.Workbook();
  await combined.xlsx.load(await reports.carrierExcel(user, "todos"));
  assert.deepEqual(combined.worksheets.map(sheet => sheet.name), ["Informe Ipiales Perú", "Ipiales", "Perú"]);
  const financialOnly = new ExcelJS.Workbook();
  await financialOnly.xlsx.load(await accounting.excel(limited, { status: "todos" }, true));
  assert.deepEqual(financialOnly.worksheets.map(sheet => sheet.name), ["Viajes"]);
  await assert.rejects(reports.carrierExcel(limited, "todos"));
});

test("las filas independientes respetan la plantilla, se guardan una sola vez y se exportan por país", async () => {
  const state = await createInitialState();
  state.trips = [];
  const store = { repository: { read: async () => state, mutate: async (op: (s: AppState) => unknown) => op(state) } } as unknown as StoreService;
  const service = new RouteReportService(store);
  const user = { id: "editor", name: "Editor", permisos: ["informes_ruta:leer", "informes_ruta:editar", "informes_ruta:exportar"] } as User;
  const peru = { tipo: "PERU" as const, requestId: "44d9cd19-26e3-4919-8304-7ef2e10cccee", fields: { fecha: "2026-11-27", cpi: "00014", flete: 0 } };
  const colombia = { tipo: "IPIALES" as const, requestId: "d018b50a-87fd-4292-bb75-466d0cd7844b", fields: { fecha: "2026-11-25", planilla: "00042", flete: 15, standBy: 3 } };
  await assert.rejects(service.create(user, { ...peru, fields: colombia.fields }));
  await assert.rejects(service.create(user, { ...colombia, fields: peru.fields }));
  await assert.rejects(service.create({ ...user, permisos: [] }, peru));
  const first = await service.create(user, peru);
  assert.equal((await service.create(user, peru)).id, first.id);
  assert.equal(first.fields.mes, 11);
  assert.equal((await service.create(user, colombia)).fields.cxcTci, 18);
  assert.equal(state.routeWorkbookRows.length, 2);
  assert.equal(state.trips.length, 0);
  for (const [country, col, value] of [["Perú", "H2", "00014"], ["Colombia", "N4", "00042"]] as const) {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await service.carrierExcel(user, country));
    assert.equal(book.worksheets[0].getCell(col).value, value);
    assert.equal(book.worksheets[0].columnCount, country === "Perú" ? 10 : 21);
  }
  const both = new ExcelJS.Workbook();
  await both.xlsx.load(await service.excel(user, { tipo: "todos" }));
  assert.deepEqual(both.worksheets[0].getColumn(1).values.slice(1), ["País", "Perú", "Colombia"]);
  assert.ok(both.worksheets[0].autoFilter);
});
