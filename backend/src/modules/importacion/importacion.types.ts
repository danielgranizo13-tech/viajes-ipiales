import { z } from "zod";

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
export const importOptionsSchema = z
  .object({
    sheet: z.string().trim().min(1).max(100).optional(),
    headerRow: z.number().int().min(1).max(30).optional(),
    mapping: z
      .record(z.enum(importFields), z.number().int().min(1).max(100))
      .optional(),
    routeMappings: z.record(z.string().max(150), z.string().uuid()).default({}),
    currency: z.enum(["USD", "PEN", "COP"]).default("USD"),
    includeFinancials: z.boolean().default(false),
  })
  .strict();
export type ImportOptions = z.infer<typeof importOptionsSchema>;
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
export const confirmImportSchema = z
  .object({
    batchId: z.string().uuid(),
    selectedRows: z.array(z.number().int().positive()).min(1).max(5000),
    motivo: z.string().trim().min(5).max(1000),
    acknowledgeHistorical: z.literal(true),
    acknowledgeNewResources: z.literal(true),
  })
  .strict();
