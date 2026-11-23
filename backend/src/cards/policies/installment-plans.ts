import { CardBillStatus, type InstallmentPlan } from '@financeiro/shared';
import type { InstallmentRow } from '../repositories/i.cards.repository.js';

/** Situação de pagamento pela soma que o banco informa. */
export function billStatus(totalCents: number, paidCents: number): CardBillStatus {
  if (totalCents <= 0 || paidCents >= totalCents) return CardBillStatus.PAID;
  return paidCents > 0 ? CardBillStatus.PARTIALLY_PAID : CardBillStatus.UNPAID;
}

/** "LOJA X PARC 03/10" → "LOJA X". */
function baseDescription(description: string): string {
  return description.replace(/\s*(parc(ela)?\.?\s*)?\d{1,2}\s*(\/|de)\s*\d{1,2}\s*$/i, '').trim();
}

/**
 * Agrupa as parcelas (já de um cartão só) em compras (UC-18): mesma data da compra, nº de
 * parcelas e valor da parcela. Sem a data da compra, a descrição entra no lugar dela.
 */
export function installmentPlans(rows: readonly InstallmentRow[]): InstallmentPlan[] {
  const groups = new Map<string, InstallmentRow[]>();
  for (const row of rows) {
    const cents = Math.abs(row.amountCents);
    const key = [
      row.purchaseDate ?? `sem-data:${baseDescription(row.description).toLowerCase()}`,
      row.installmentCount,
      cents,
    ].join('|');
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  return [...groups.values()]
    .map((group) => {
      const latest = group.reduce((a, b) => (b.installmentNumber > a.installmentNumber ? b : a));
      const installmentCents = Math.abs(latest.amountCents);
      const remainingCount = latest.installmentCount - latest.installmentNumber;
      return {
        description: baseDescription(latest.description) || latest.description,
        purchaseDate: latest.purchaseDate,
        installmentCount: latest.installmentCount,
        lastInstallmentNumber: latest.installmentNumber,
        installmentCents,
        remainingCount,
        remainingCents: remainingCount * installmentCents,
      };
    })
    .sort((a, b) => b.remainingCents - a.remainingCents);
}
