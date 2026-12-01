import { CommitmentAmountType, OccurrenceDisplayStatus, PaymentMethod } from '@financeiro/shared';

export const AMOUNT_TYPE_LABELS: Record<CommitmentAmountType, string> = {
  [CommitmentAmountType.FIXED]: 'Fixo',
  [CommitmentAmountType.ESTIMATED]: 'Estimado (média das últimas)',
  [CommitmentAmountType.MONTHLY_INPUT]: 'Informado a cada mês',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  [PaymentMethod.BOLETO]: 'Boleto',
  [PaymentMethod.PIX]: 'Pix',
  [PaymentMethod.CARD]: 'Cartão',
  [PaymentMethod.AUTO_DEBIT]: 'Débito automático',
  [PaymentMethod.OTHER]: 'Outro',
};

export const OCCURRENCE_STATUS_LABELS: Record<OccurrenceDisplayStatus, string> = {
  [OccurrenceDisplayStatus.EXPECTED]: 'Prevista',
  [OccurrenceDisplayStatus.OVERDUE]: 'Atrasada',
  [OccurrenceDisplayStatus.SETTLED]: 'Paga',
  [OccurrenceDisplayStatus.SKIPPED]: 'Pulada',
};

/** Classe do selo de cada status. */
export const OCCURRENCE_STATUS_BADGES: Record<OccurrenceDisplayStatus, string> = {
  [OccurrenceDisplayStatus.EXPECTED]: 'badge badge-ghost badge-sm',
  [OccurrenceDisplayStatus.OVERDUE]: 'badge badge-warning badge-soft badge-sm',
  [OccurrenceDisplayStatus.SETTLED]: 'badge badge-ghost badge-sm',
  [OccurrenceDisplayStatus.SKIPPED]: 'badge badge-ghost badge-sm',
};

/** "dd/mm" de um `AAAA-MM-DD`. */
export function dayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
