import { NotificationType } from '@financeiro/shared';
import {
  dueText,
  isLastDayOfMonth,
  notificationDrafts,
  snapshotKey,
} from './notification-rules.js';

const base = {
  today: '2026-11-27',
  userIds: ['ana', 'bia'],
  bills: [],
  cardBills: [],
  missingSnapshots: [],
};

describe('notification-rules', () => {
  it('textos de vencimento', () => {
    expect(dueText('2026-11-27', '2026-11-27')).toBe('hoje');
    expect(dueText('2026-11-27', '2026-11-28')).toBe('amanhã');
    expect(dueText('2026-11-27', '2026-11-30')).toBe('em 3 dias (30/11)');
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
          periodStart: '2026-10-22',
          periodEnd: '2026-11-21',
          openCents: 150_000,
        },
        {
          billId: 'b2',
          accountId: 'acc',
          accountName: 'Nubank',
          ownerId: 'ana',
          dueDate: '2026-12-05',
          periodStart: '2026-10-22',
          periodEnd: '2026-11-21',
          openCents: 150_000,
        },
        {
          billId: 'b3',
          accountId: 'acc',
          accountName: 'Nubank',
          ownerId: 'ana',
          dueDate: '2026-11-28',
          periodStart: '2026-10-22',
          periodEnd: '2026-11-21',
          openCents: 0,
        },
      ],
    });
    expect(drafts).toEqual([
      expect.objectContaining({
        userId: 'ana',
        type: NotificationType.CARD_BILL_DUE_SOON,
        referenceKey: 'b1',
        link: '/accounts/acc/card?fatura=2026-11',
      }),
    ]);
    // Data fixa no título e o período das compras no corpo: o aviso diz de que fatura é.
    expect(drafts[0]!.title).toBe('Fatura do Nubank vence em 30/11');
    expect(drafts[0]!.body).toMatch(/^Compras de 22\/10 a 21\/11 · em aberto: R\$\s*1\.500,00$/);
  });

  it('retrato da caixinha: só no último dia do mês, para o dono ou os dois (UC-64)', () => {
    const missingSnapshots = [
      { accountId: 'turbo', accountName: 'Caixinha Turbo', ownerId: 'ana' },
      { accountId: 'casa', accountName: 'Caixinha da casa', ownerId: null },
    ];
    expect(notificationDrafts({ ...base, today: '2026-11-29', missingSnapshots })).toEqual([]);
    const drafts = notificationDrafts({ ...base, today: '2026-11-30', missingSnapshots });
    expect(drafts.map((draft) => [draft.userId, draft.referenceKey])).toEqual([
      ['ana', 'turbo:2026-11'],
      ['ana', 'casa:2026-11'],
      ['bia', 'casa:2026-11'],
    ]);
    expect(drafts[0]).toMatchObject({
      type: NotificationType.INVESTMENT_SNAPSHOT_MISSING,
      title: 'Registre o saldo da Caixinha Turbo',
      body: 'Sem o retrato de 11/2026, o mês fica sem rendimento.',
      link: '/wealth/investments/turbo',
    });
    expect(isLastDayOfMonth('2028-02-29')).toBe(true);
    expect(isLastDayOfMonth('2027-02-28')).toBe(true);
    expect(isLastDayOfMonth('2028-02-28')).toBe(false);
    expect(snapshotKey('x', '2026-12-31')).toBe('x:2026-12');
  });
});
