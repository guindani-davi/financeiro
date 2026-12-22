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
  /** Compras da fatura: do fechamento anterior à véspera do fechamento (`AAAA-MM-DD`). */
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly openCents: number;
}

/** Caixinha ativa sem retrato no mês (UC-64). */
export interface MissingSnapshot {
  readonly accountId: string;
  readonly accountName: string;
  /** `null` = conta do casal. */
  readonly ownerId: string | null;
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
  /** Caixinhas sem retrato no mês de `today`. */
  readonly missingSnapshots: readonly MissingSnapshot[];
}

/** Referência do aviso de retrato: a caixinha e o mês (`AAAA-MM`). */
export function snapshotKey(accountId: string, month: string): string {
  return `${accountId}:${month.slice(0, 7)}`;
}

/** Último dia do mês de `date` (`AAAA-MM-DD`). */
export function isLastDayOfMonth(date: string): boolean {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.getUTCDate() === 1;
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

const money = (cents: number) => Money.fromCents(cents).format();

/**
 * Avisos do dia (UC-38). Cada um tem uma referência estável: o job pode rodar de novo sem
 * repetir. Nada privado (G20): compromissos nunca são de mesada; a fatura e o retrato vão para o
 * dono do cartão ou da caixinha (os dois, se for do casal).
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
        // Data fixa: o aviso fica como foi escrito até se resolver.
        title: `Fatura do ${card.accountName} vence em ${dayMonth(card.dueDate)}`,
        body: `Compras de ${dayMonth(card.periodStart)} a ${dayMonth(card.periodEnd)} · em aberto: ${money(card.openCents)}`,
        link: `/accounts/${card.accountId}/card?fatura=${card.dueDate.slice(0, 7)}`,
      });
    }
  }

  // No último dia do mês, o lembrete do retrato de cada caixinha que ainda não tem (UC-64).
  if (isLastDayOfMonth(input.today)) {
    const month = `${input.today.slice(5, 7)}/${input.today.slice(0, 4)}`;
    for (const box of input.missingSnapshots) {
      for (const userId of recipients(box.ownerId)) {
        drafts.push({
          userId,
          type: NotificationType.INVESTMENT_SNAPSHOT_MISSING,
          referenceKey: snapshotKey(box.accountId, input.today),
          title: `Registre o saldo da ${box.accountName}`,
          body: `Sem o retrato de ${month}, o mês fica sem rendimento.`,
          link: `/wealth/investments/${box.accountId}`,
        });
      }
    }
  }

  return drafts;
}
