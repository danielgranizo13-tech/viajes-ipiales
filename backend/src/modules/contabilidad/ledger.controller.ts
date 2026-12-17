import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Permiso } from "../../common/decorators/permiso.decorator";
import { parse } from "../../common/pipes/validation.pipe";
import type { User } from "../../domain/types";
import {
  LedgerService,
  invoiceSchema,
  paymentSchema,
  expenseSchema,
  reconcileSchema,
  initializeLedgerSchema,
  editInvoiceSchema,
  editPaymentSchema,
  editExpenseSchema,
} from "./ledger.service";
@Controller("accounting/trips/:id")
export class LedgerController {
  constructor(@Inject(LedgerService) private readonly service: LedgerService) {}
  @Permiso("contabilidad:leer") @Get("ledger") get(
    @CurrentUser() user: User,
    @Param("id") id: string,
  ) {
    return this.service.get(user, id);
  }
  @Permiso("contabilidad:facturas", "contabilidad:pagos", "contabilidad:gastos")
  @Post("ledger/initialize")
  initialize(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.initialize(
      user,
      id,
      parse(initializeLedgerSchema, body),
    );
  }
  @Permiso("contabilidad:facturas") @Post("invoices") invoice(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.invoice(user, id, parse(invoiceSchema, body));
  }
  @Permiso("contabilidad:pagos") @Post("payments") payment(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.payment(user, id, parse(paymentSchema, body));
  }
  @Permiso("contabilidad:gastos") @Post("expenses") expense(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.service.expense(user, id, parse(expenseSchema, body));
  }
  @Permiso("contabilidad:facturas") @Patch("invoices/:invoiceId") editInvoice(
    @CurrentUser() user: User, @Param("id") id: string, @Param("invoiceId") invoiceId: string, @Body() body: unknown,
  ) { return this.service.editInvoice(user, id, invoiceId, parse(editInvoiceSchema, body)); }
  @Permiso("contabilidad:pagos") @Patch("payments/:paymentId") editPayment(
    @CurrentUser() user: User, @Param("id") id: string, @Param("paymentId") paymentId: string, @Body() body: unknown,
  ) { return this.service.editPayment(user, id, paymentId, parse(editPaymentSchema, body)); }
  @Permiso("contabilidad:gastos") @Patch("expenses/:expenseId") editExpense(
    @CurrentUser() user: User, @Param("id") id: string, @Param("expenseId") expenseId: string, @Body() body: unknown,
  ) { return this.service.editExpense(user, id, expenseId, parse(editExpenseSchema, body)); }
  @Permiso("contabilidad:pagos") @Delete("payments/:paymentId") deletePayment(
    @CurrentUser() user: User, @Param("id") id: string, @Param("paymentId") paymentId: string,
  ) { return this.service.deletePayment(user, id, paymentId); }
  @Permiso("contabilidad:gastos") @Delete("expenses/:expenseId") deleteExpense(
    @CurrentUser() user: User, @Param("id") id: string, @Param("expenseId") expenseId: string,
  ) { return this.service.deleteExpense(user, id, expenseId); }
  @Permiso("contabilidad:conciliar")
  @Patch("payments/:paymentId/reconcile")
  reconcile(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Param("paymentId") paymentId: string,
    @Body() body: unknown,
  ) {
    return this.service.reconcile(
      user,
      id,
      paymentId,
      parse(reconcileSchema, body),
    );
  }
  @Permiso("contabilidad:facturas")
  @Delete("invoices/:invoiceId")
  deleteInvoice(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Param("invoiceId") invoiceId: string,
  ) {
    return this.service.deleteInvoice(
      user,
      id,
      invoiceId,
    );
  }
}
