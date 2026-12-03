import {
  type CardBill,
  CardBillStatus,
  cardBillDates,
  type InstallmentPlan,
} from '@financeiro/shared';
import type { CardMonthRow, InstallmentRow } from '../repositories/i.cards.repository.js';

/**
 * Faturas calculadas (UC-18): por competência, o total (compras menos estornos) e quanto dele
 * foi pago. Os pagamentos de todos os meses formam um caixa único que quita as faturas mais
 * antigas primeiro (como o banco faz). A fatura que ainda não fechou em `today` fica "aberta".
 */
export function cardBills(
  months: readonly CardMonthRow[],
  closingDay: number,
  dueDay: number,
  today: string,
): CardBill[] {
  let pool = months.reduce((sum, month) => sum + month.paymentsCents, 0);
  const ordered = [...months].sort((a, b) => a.referenceMonth.localeCompare(b.referenceMonth));
  const bills = ordered
    .filter((month) => month.chargesCents !== 0)
    .map((month): CardBill => {
      const { closingDate, dueDate } = cardBillDates(month.referenceMonth, closingDay, dueDay);
      const totalCents = month.chargesCents;
      const paidCents = Math.max(0, Math.min(totalCents, pool));
      pool -= paidCents;
      return {
        referenceMonth: month.referenceMonth,
        closingDate,
        dueDate,
        totalCents,
        paidCents,
        status: billStatus(totalCents, paidCents, closingDate, today),
      };
    });
  return bills.reverse();
}

export function billStatus(
  totalCents: number,
  paidCents: number,
  closingDate: string,
  today: string,
): CardBillStatus {
  if (totalCents <= 0 || paidCents >= totalCents) return CardBillStatus.PAID;
  // Fecha no começo do dia do fechamento: nesse dia ela já está fechada.
  if (today < closingDate) return CardBillStatus.OPEN;
  return paidCents > 0 ? CardBillStatus.PARTIALLY_PAID : CardBillStatus.UNPAID;
}

/**
 * Compras parceladas (UC-18): as parcelas criadas juntas (mesma data da compra e nº de
 * parcelas). O que falta = parcelas em competências depois do mês atual.
 */
export function installmentPlans(
  rows: readonly InstallmentRow[],
  currentMonth: string,
): InstallmentPlan[] {
  const groups = new Map<string, InstallmentRow[]>();
  for (const row of rows) {
    const key = `${row.purchaseDate}|${row.installmentCount}|${row.description.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()]
    .map((group) => {
      const remaining = group.filter((row) => row.referenceMonth > currentMonth);
      const first = group[0]!;
      return {
        description: first.description,
        purchaseDate: first.purchaseDate,
        installmentCount: first.installmentCount,
        totalCents: group.reduce((sum, row) => sum + Math.abs(row.amountCents), 0),
        remainingCount: remaining.length,
        remainingCents: remaining.reduce((sum, row) => sum + Math.abs(row.amountCents), 0),
      };
    })
    .filter((plan) => plan.remainingCount > 0)
    .sort((a, b) => b.remainingCents - a.remainingCents);
}
