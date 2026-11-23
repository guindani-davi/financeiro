import { Transaction, TransactionItem, TransactionType } from '@financeiro/shared';
import type { TransactionRecord } from '../models/transaction-record.js';
import { AllowancePrivacyPolicy } from './allowance-privacy.policy.js';
import { TransactionWritePolicy } from './transaction-write.policy.js';

const ANA = 'user-ana';
const BIA = 'user-bia';

function record(
  ownerId: string | null,
  amountCents: number,
  items: [amount: number, isPrivate: boolean][],
  type = TransactionType.EXPENSE,
): TransactionRecord {
  return {
    transaction: new Transaction(
      'tx-1',
      'acc-1',
      type,
      '2026-11-10',
      '2026-11-01',
      amountCents,
      'Mercado',
      'Mercado',
      null,
      items.map(
        ([amount, isPrivate], index) =>
          new TransactionItem(`item-${index}`, `sub-${index}`, amount, null, isPrivate),
      ),
      '2026-11-10T12:00:00.000Z',
    ),
    accountOwnerId: ownerId,
    archivedAt: null,
  };
}

describe('AllowancePrivacyPolicy', () => {
  const policy = new AllowancePrivacyPolicy();

  it('o dono vê tudo, inclusive a mesada', () => {
    const mixed = record(ANA, -15_000, [
      [10_000, false],
      [5_000, true],
    ]);
    expect(policy.isVisible(mixed, ANA)).toBe(true);
    expect(policy.redact(mixed, ANA)).toBe(mixed.transaction);
  });

  it('o outro não vê transação só de mesada', () => {
    expect(policy.isVisible(record(ANA, -2_000, [[2_000, true]]), BIA)).toBe(false);
  });

  it('numa transação mista, o outro vê só a parte não privada, com o valor reduzido', () => {
    const redacted = policy.redact(
      record(ANA, -15_000, [
        [10_000, false],
        [5_000, true],
      ]),
      BIA,
    );
    expect(redacted.amountCents).toBe(-10_000);
    expect(redacted.items).toHaveLength(1);
    expect(redacted.items.every((item) => !item.isPrivate)).toBe(true);
  });

  it('receita mista mantém o sinal positivo', () => {
    const redacted = policy.redact(
      record(
        ANA,
        8_000,
        [
          [6_000, false],
          [2_000, true],
        ],
        TransactionType.INCOME,
      ),
      BIA,
    );
    expect(redacted.amountCents).toBe(6_000);
  });

  it('transação sem itens (ajuste) é visível e não muda', () => {
    const adjustment = record(ANA, 700, [], TransactionType.ADJUSTMENT);
    expect(policy.isVisible(adjustment, BIA)).toBe(true);
    expect(policy.redact(adjustment, BIA)).toBe(adjustment.transaction);
  });

  it('conta do casal: os dois veem tudo', () => {
    const shared = record(null, -5_000, [[5_000, false]]);
    expect(policy.isVisible(shared, BIA)).toBe(true);
  });
});

describe('TransactionWritePolicy (G1)', () => {
  const policy = new TransactionWritePolicy();

  it('conta com dono: só o dono altera', () => {
    expect(policy.canWrite(ANA, TransactionType.EXPENSE, ANA)).toBe(true);
    expect(policy.canWrite(ANA, TransactionType.EXPENSE, BIA)).toBe(false);
  });

  it('conta do casal: os dois alteram', () => {
    expect(policy.canWrite(null, TransactionType.EXPENSE, BIA)).toBe(true);
  });

  it('transferência: qualquer um dos dois', () => {
    expect(policy.canWrite(ANA, TransactionType.TRANSFER, BIA)).toBe(true);
  });
});
