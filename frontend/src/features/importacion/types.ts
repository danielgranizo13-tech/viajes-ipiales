export const importFields = [
  "date",
  "driver",
  "plate",
  "trailer",
  "company",
  "route",
  "cargo",
  "client",
  "reference",
  "freight",
  "cost",
  "fuel",
  "advance",
  "invoice",
] as const;
export type ImportField = (typeof importFields)[number];
export const fieldLabels: Record<ImportField, string> = {
  date: "Fecha",
  driver: "Conductor",
  plate: "Placa del vehículo",
  trailer: "Arrastre",
  company: "Empresa",
  route: "Ruta",
  cargo: "Carga",
  client: "Cliente",
  reference: "Referencia / planilla",
  freight: "Flete al cliente",
  cost: "Costo de transporte",
  fuel: "Combustible",
  advance: "Anticipo",
  invoice: "Factura",
};
export interface ImportRow {
  rowNumber: number;
  fingerprint: string;
  duplicate: boolean;
  issues: string[];
  warnings: string[];
  values: {
    date: string;
    driver: string;
    plate: string;
    trailer: string;
    company: string;
    route: string;
    routeId: string;
    cargo: string;
    client: string;
    reference: string;
    freight: number;
    cost: number;
    fuel: number;
    advance: number;
    invoice: string;
  };
  original: Record<string, string | number | null>;
}
export interface ImportSummary {
  total: number;
  valid: number;
  invalid: number;
  duplicates: number;
  warnings: number;
  currencies: string[];
  requiresReview: boolean;
}
export interface ImportPreview {
  batchId: string;
  fileName: string;
  createdAt: string;
  currency: "USD" | "PEN" | "COP";
  includeFinancials: boolean;
  sheetName: string;
  headerRow: number;
  headers: { column: number; label: string }[];
  sheets: { name: string; rows: number }[];
  suggestedMapping: Partial<Record<ImportField, number>>;
  mapping: Partial<Record<ImportField, number>>;
  routeValues: string[];
  rows: ImportRow[];
  summary: ImportSummary;
}
export interface ImportHistory {
  id: string;
  fileName: string;
  sheetName: string;
  createdAt: string;
  status: "PREVIEW" | "CONFIRMED";
  confirmedAt?: string | null;
  imported: number;
  summary: ImportSummary;
}
export interface ImportResult {
  batchId: string;
  alreadyConfirmed: boolean;
  imported: number;
  notSelected?: number;
  createdResources?: {
    companies: number;
    vehicles: number;
    drivers: number;
    trailers: number;
  };
}
export interface ImportBatchDetail {
  id: string;
  fileName: string;
  sheetName: string;
  createdAt: string;
  confirmedAt?: string | null;
  status: "PREVIEW" | "CONFIRMED";
  options: {
    currency: "USD" | "PEN" | "COP";
    includeFinancials: boolean;
    headerRow: number;
    mapping: Partial<Record<ImportField, number>>;
    headers: { column: number; label: string }[];
    routeMappings?: Record<string, string>;
  };
  rows: ImportRow[];
  summary: ImportSummary & { imported?: number; notSelected?: number };
  records: { rowNumber: number; tripId: string; code: string }[];
}
