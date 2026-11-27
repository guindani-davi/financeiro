import { Money, NotificationType } from '@financeiro/shared';

/** Conta da casa de despesa ainda prevista. */
export interface OpenBill {
  readonly occurrenceId: string;
  readonly name: string;
  readonly dueDate: string;
  readonly expectedAmountCents: number | null;
  readonly payerId: string | null;
  readonly reminderDaysBefore: number;
}

/** Fatura fechada ainda não paga. */
export interface OpenCardBill {
  readonly billId: string;
  readonly accountId: string;
  readonly accountName: string;
  /** `null` = conta do casal. */
  readonly ownerId: string | null;
  readonly dueDate: string;
  readonly openCents: number;
}

/** Importadas a revisar há mais de 7 dias, por dono da conta. */
export interface StaleReview {
  readonly ownerId: string;
  readonly count: number;
}

export interface NotificationDraft {
  readonly userId: string;
  readonly type: NotificationType;
  readonly referenceKey: string;
  readonly title: string;
  readonly body: string;
  readonly link: string;
}

export interface NotificationRulesInput {
  readonly today: string;
  readonly userIds: readonly string[];
  readonly bills: readonly OpenBill[];
  readonly cardBills: readonly OpenCardBill[];
  readonly staleReviews: readonly StaleReview[];
}

/** Antecedência do aviso de fatura (UC-38). */
export const CARD_BILL_DAYS_BEFORE = 3;

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function dayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** "hoje", "amanhã" ou "em 3 dias (20/11)". */
export function dueText(today: string, dueDate: string): string {
  const days = daysBetween(today, dueDate);
  if (days === 0) return 'hoje';
  if (days === 1) return 'amanhã';
  return `em ${days} dias (${dayMonth(dueDate)})`;
}

/** Semana ISO (`2026-W48`): o aviso de revisão pendente volta no máximo uma vez por semana. */
export function isoWeek(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  const weekday = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - weekday + 3);
  const firstThursday = new Date(Date.UTC(day.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((day.getTime() - firstThursday.getTime()) / 86_400_000 -
        3 +
        ((firstThursday.getUTCDay() + 6) % 7)) /
        7,
    );
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

const money = (cents: number) => Money.fromCents(cents).format();

/**
 * Avisos do dia (UC-38). Cada um tem uma referência estável: o job pode rodar de novo sem
 * repetir. Nada privado (G20): compromissos nunca são de mesada e a revisão vai só com a
 * quantidade, para o dono da conta.
 */
export function notificationDrafts(input: NotificationRulesInput): NotificationDraft[] {
  const drafts: NotificationDraft[] = [];
  const recipients = (ownerId: string | null) => (ownerId === null ? input.userIds : [ownerId]);

  for (const bill of input.bills) {
    const days = daysBetween(input.today, bill.dueDate);
    const base = { referenceKey: bill.occurrenceId, link: '/planning/commitments' };
    let draft: Omit<NotificationDraft, 'userId'> | null = null;
    if (days < 0) {
      draft = {
        ...base,
        type: NotificationType.COMMITMENT_OVERDUE,
        title: `${bill.name} está atrasada`,
        body:
          `Venceu em ${dayMonth(bill.dueDate)}.` +
          (bill.expectedAmountCents === null
            ? ''
            : ` Previsto: ${money(bill.expectedAmountCents)}.`),
      };
    } else if (days <= bill.reminderDaysBefore) {
      draft =
        bill.expectedAmountCents === null
          ? {
              ...base,
              type: NotificationType.COMMITMENT_INPUT_NEEDED,
              title: `Informe o valor de ${bill.name}`,
              body: `Vence ${dueText(input.today, bill.dueDate)}.`,
            }
          : {
              ...base,
              type: NotificationType.COMMITMENT_DUE_SOON,
              title: `${bill.name} vence ${dueText(input.today, bill.dueDate)}`,
              body: `Previsto: ${money(bill.expectedAmountCents)}.`,
            };
    }
    if (draft) {
      for (const userId of recipients(bill.payerId)) drafts.push({ ...draft, userId });
    }
  }

  for (const card of input.cardBills) {
    const days = daysBetween(input.today, card.dueDate);
    if (days < 0 || days > CARD_BILL_DAYS_BEFORE || card.openCents <= 0) continue;
    for (const userId of recipients(card.ownerId)) {
      drafts.push({
        userId,
        type: NotificationType.CARD_BILL_DUE_SOON,
        referenceKey: card.billId,
        title: `Fatura do ${card.accountName} vence ${dueText(input.today, card.dueDate)}`,
        body: `Em aberto: ${money(card.openCents)}.`,
        link: `/accounts/${card.accountId}/card`,
      });
    }
  }

  for (const review of input.staleReviews) {
    if (review.count <= 0) continue;
    drafts.push({
      userId: review.ownerId,
      type: NotificationType.REVIEW_PENDING,
      referenceKey: isoWeek(input.today),
      title:
        review.count === 1
          ? '1 lançamento do banco espera revisão'
          : `${review.count} lançamentos do banco esperam revisão`,
      body: 'Há mais de 7 dias em A revisar.',
      link: '/transactions/inbox',
    });
  }

  return drafts;
}
