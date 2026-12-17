/** Campos de las plantillas Ipiales.xlsx y Perú.xlsx. */
export const routeReportKinds = ["IPIALES", "PERU"] as const;
export type RouteReportKind = (typeof routeReportKinds)[number];
export type RouteReportValue = string | number;
export type RouteReportFields = Record<string, RouteReportValue>;

export const commonReportColumns = [
  { key: "fecha", label: "Fecha", type: "date" },
  { key: "mes", label: "Mes", type: "derived" },
  { key: "conductor", label: "Nombre conductor", type: "text" },
  { key: "placa", label: "Placa / vehículo", type: "text" },
  { key: "ruta", label: "Ruta", type: "text" },
] as const;
export const ipialesReportColumns = [
  { key: "arrastre", label: "Arrastre", type: "text" },
  { key: "operadora", label: "Operadora", type: "text" },
  { key: "descargueLugar", label: "Descargue (I)", type: "text" },
  { key: "detalle", label: "Detalle", type: "text" },
  { key: "flete", label: "Flete", type: "money" },
  { key: "descargueMonto", label: "Descargue", type: "money" },
  { key: "standBy", label: "Stand by", type: "money" },
  { key: "facturaNvp", label: "Factura NVP", type: "text" },
  { key: "planilla", label: "Planilla", type: "text" },
  { key: "combustibleTotal", label: "Combustible total", type: "money" },
  { key: "efectivo", label: "Efectivo", type: "money" },
  { key: "fleteTci", label: "Flete a TCI", type: "money" },
  { key: "numeroFactura", label: "No. factura", type: "text" },
  { key: "facturaTrans", label: "Factura trans.", type: "text" },
  { key: "fleteTransp", label: "Flete transp.", type: "money" },
  { key: "cxcTci", label: "CxC - TCI", type: "derived" },
] as const;
export const peruReportColumns = [
  { key: "empresa", label: "Empresa", type: "text" },
  { key: "producto", label: "Producto", type: "text" },
  { key: "cpi", label: "CPI", type: "text" },
  { key: "flete", label: "Flete", type: "money" },
  { key: "pagoFlete", label: "Pago de flete", type: "money" },
] as const;
export const routeReportColumns = [
  ...commonReportColumns,
  ...ipialesReportColumns,
  ...peruReportColumns.filter((column) => column.key !== "flete"),
] as const;
export const workbookLayout = {
  IPIALES: {
    keys: ["fecha","mes","conductor","placa","arrastre","operadora","ruta","descargueLugar","detalle","flete","descargueMonto","standBy","facturaNvp","planilla","combustibleTotal","efectivo","fleteTci","numeroFactura","facturaTrans","fleteTransp","cxcTci"],
    headers: ["FECHA","MES","NOMBRE CONDUCTOR","PLACA","ARRASTRE","OPERADORA","RUTA","DESCARGUE (I)","DETALLE","FLETE","DESCARGUE","STAND BY","FACTURA NVP","PLANILLA","COMBUSTIBLE TOTAL","EFECTIVO","FLETE A TCI","No. FACTURA","FACTURA TRANS.","FLETE TRANSP.","CxC - TCI"],
  },
  PERU: {
    keys: ["fecha","mes","ruta","conductor","empresa","placa","producto","cpi","flete","pagoFlete"],
    headers: ["FECHA","MES","RUTA","CONDUCTOR","EMPRESA","VEHICULO","PRODUCTO","CPI","FLETE ","PAGO DE FLETE "],
  },
} as const;

export function workbookColumns(kind: RouteReportKind) {
  const layout = workbookLayout[kind];
  return layout.keys.map((key, i) => ({
    key,
    label: layout.headers[i].trim(),
    type: routeReportColumns.find(column => column.key === key)!.type,
  }));
}

export function reportKind(country: string | null | undefined, destination = ""): RouteReportKind | null {
  return country === "Colombia" && /ipiales/i.test(destination) ? "IPIALES" : country === "Perú" ? "PERU" : null;
}
export function reportMonth(fecha: string): number | "" {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  return match && Number(match[2]) >= 1 && Number(match[2]) <= 12 ? Number(match[2]) : "";
}
export function reportCxc(fields: RouteReportFields): number {
  return Number(fields.flete || 0) + Number(fields.descargueMonto || 0) + Number(fields.standBy || 0);
}

export type RouteCountry = "Colombia" | "Perú";
export interface CarrierTripRow {
  id: string;
  country: RouteCountry;
  code: string;
  fields: RouteReportFields;
}
export const carrierColumns = (country: RouteCountry) => [
  ...commonReportColumns.filter((c) => c.key !== "mes"),
  ...(country === "Colombia"
    ? ipialesReportColumns.filter((c) => ["operadora", "arrastre", "planilla", "facturaTrans", "fleteTransp"].includes(c.key))
    : peruReportColumns.filter((c) => ["empresa", "producto", "cpi", "pagoFlete"].includes(c.key))),
];

export const accountingReferences = {
  "Colombia": [
    { key: "planilla", label: "Planilla / hoja de ruta" },
    { key: "carrierInvoice", label: "Factura del transportista" },
    { key: "cashReference", label: "Referencia de efectivo" },
  ],
  "Perú": [{ key: "cpi", label: "Carta de Porte Internacional (CPI)" }],
} as const;
