import type { Accounting, Permiso } from "../../types";

export interface LedgerInvoice {
  id: string;
  number: string;
  currency: Accounting["currency"];
  total: number;
  paid: number;
  issuedAt: string;
  dueAt?: string;
  status: "OPEN" | "VOID";
  note: string;
}
export interface LedgerPayment {
  id: string;
  invoiceId?: string;
  currency: Accounting["currency"];
  amount: number;
  paidAt: string;
  reference: string;
  reconciled: boolean;
  reconciledAt?: string;
  note: string;
  status?: "ACTIVE" | "VOID";
}
export const expenseCategories = {
  TRANSPORTE: "Transporte",
  COMBUSTIBLE: "Combustible",
  PEAJE: "Peaje",
  DESCARGA: "Descarga",
  ESTADIA: "Estadía",
  OTRO: "Otro",
} as const;
export interface LedgerExpense {
  id: string;
  category: keyof typeof expenseCategories;
  currency: Accounting["currency"];
  amount: number;
  incurredAt: string;
  reference: string;
  note: string;
  status?: "ACTIVE" | "VOID";
}
export interface Ledger {
  tripId: string;
  code: string;
  currency: Accounting["currency"];
  accounting: Accounting;
  invoices: LedgerInvoice[];
  payments: LedgerPayment[];
  expenses: LedgerExpense[];
  totals: {
    invoiced: number;
    collected: number;
    pending: number;
    expenses: number;
    unreconciled: number;
  };
  detailed: boolean;
}
export type LedgerAction =
  | {
      kind:
        "invoice" | "payment" | "expense" | "initialize" | "close" | "reopen";
    }
  | { kind: "void"; invoice: LedgerInvoice }
  | { kind: "editInvoice"; invoice: LedgerInvoice }
  | { kind: "editPayment" | "voidPayment"; payment: LedgerPayment }
  | { kind: "editExpense" | "voidExpense"; expense: LedgerExpense }
  | { kind: "reconcile"; payment: LedgerPayment };
export function actionAllowed(
  action: LedgerAction,
  can: (permission: Permiso) => boolean,
) {
  switch (action.kind) {
    case "invoice":
    case "void":
    case "editInvoice":
      return can("contabilidad:facturas");
    case "payment":
    case "editPayment":
    case "voidPayment":
      return can("contabilidad:pagos");
    case "expense":
    case "editExpense":
    case "voidExpense":
      return can("contabilidad:gastos");
    case "reconcile":
      return can("contabilidad:conciliar");
    case "initialize":
      return (
        can("contabilidad:facturas") &&
        can("contabilidad:pagos") &&
        can("contabilidad:gastos")
      );
    case "close":
      return can("contabilidad:editar") && can("contabilidad:cerrar");
    case "reopen":
      return can("contabilidad:reabrir");
  }
}
export function needsInitialization(ledger: Ledger) {
  const a = ledger.accounting;
  return (
    !ledger.detailed &&
    Boolean(a.freight || a.cost || a.fuel || a.invoice || a.paid)
  );
}
