import { NotificationType } from '@financeiro/shared';
import { dueText, isoWeek, notificationDrafts } from './notification-rules.js';

const base = {
  today: '2026-11-27',
  userIds: ['ana', 'bia'],
  bills: [],
  cardBills: [],
  staleReviews: [],
};

describe('notification-rules', () => {
  it('textos de vencimento e semana ISO', () => {
    expect(dueText('2026-11-27', '2026-11-27')).toBe('hoje');
    expect(dueText('2026-11-27', '2026-11-28')).toBe('amanhã');
    expect(dueText('2026-11-27', '2026-11-30')).toBe('em 3 dias (30/11)');
    expect(isoWeek('2026-11-27')).toBe('2026-W48');
    expect(isoWeek('2027-01-01')).toBe('2026-W53');
  });

  it('conta da casa: a vencer, atrasada e a informar; responsável ou os dois', () => {
    const drafts = notificationDrafts({
      ...base,
      bills: [
        {
          occurrenceId: 'o-light',
          name: 'Luz',
          dueDate: '2026-11-29',
          expectedAmountCents: 20_000,
          payerId: 'ana',
          reminderDaysBefore: 3,
        },
        {
          occurrenceId: 'o-condo',
          name: 'Condomínio',
          dueDate: '2026-11-20',
          expectedAmountCents: 80_000,
          payerId: null,
          reminderDaysBefore: 3,
        },
        {
          occurrenceId: 'o-flat',
          name: 'Apartamento',
          dueDate: '2026-11-30',
          expectedAmountCents: null,
          payerId: 'bia',
          reminderDaysBefore: 5,
        },
        {
          occurrenceId: 'o-far',
          name: 'Internet',
          dueDate: '2026-12-10',
          expectedAmountCents: 10_000,
          payerId: null,
          reminderDaysBefore: 3,
        },
      ],
    });
    expect(drafts.map((draft) => [draft.userId, draft.type, draft.title])).toEqual([
      ['ana', NotificationType.COMMITMENT_DUE_SOON, 'Luz vence em 2 dias (29/11)'],
      ['ana', NotificationType.COMMITMENT_OVERDUE, 'Condomínio está atrasada'],
      ['bia', NotificationType.COMMITMENT_OVERDUE, 'Condomínio está atrasada'],
      ['bia', NotificationType.COMMITMENT_INPUT_NEEDED, 'Informe o valor de Apartamento'],
    ]);
    expect(drafts[0]!.body).toMatch(/Previsto: R\$\s*200,00/);
  });

  it('fatura a 3 dias, só com valor em aberto, para o dono do cartão', () => {
    const drafts = notificationDrafts({
      ...base,
      cardBills: [
        {
          billId: 'b1',
          accountId: 'acc',
          accountName: 'Nubank',
          ownerId: 'ana',
          dueDate: '2026-11-30',
          openCents: 150_000,
        },
        {
          billId: 'b2',
          accountId: 'acc',
          accountName: 'Nubank',
          ownerId: 'ana',
          dueDate: '2026-12-05',
          openCents: 150_000,
        },
        {
          billId: 'b3',
          accountId: 'acc',
          accountName: 'Nubank',
          ownerId: 'ana',
          dueDate: '2026-11-28',
          openCents: 0,
        },
      ],
    });
    expect(drafts).toEqual([
      expect.objectContaining({
        userId: 'ana',
        type: NotificationType.CARD_BILL_DUE_SOON,
        referenceKey: 'b1',
        link: '/accounts/acc/card',
      }),
    ]);
  });

  it('revisão pendente: só a quantidade, para o dono, uma vez por semana', () => {
    const [draft] = notificationDrafts({ ...base, staleReviews: [{ ownerId: 'bia', count: 4 }] });
    expect(draft).toEqual({
      userId: 'bia',
      type: NotificationType.REVIEW_PENDING,
      referenceKey: '2026-W48',
      title: '4 lançamentos do banco esperam revisão',
      body: 'Há mais de 7 dias em A revisar.',
      link: '/transactions/inbox',
    });
  });
});
