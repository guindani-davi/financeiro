import type { Person } from '@financeiro/shared';
import { summarize } from './receivables.js';

const person = (id: string, name: string): Person => ({
  id,
  name,
  document: null,
  pixKey: null,
  notes: null,
  archived: false,
  updatedAt: 'v1',
});

describe('receivables', () => {
  it('em aberto = esperado − recebido − baixado − crédito; quitadas saem', () => {
    const summary = summarize(
      [person('mae', 'Mãe'), person('pai', 'Pai'), person('tio', 'Tio'), person('vo', 'Vó')],
      [
        {
          personId: 'pai',
          expectedAmountCents: 30_000,
          receivedAmountCents: 10_000,
          writtenOffAmountCents: 5_000,
          creditAmountCents: 0,
        },
        {
          personId: 'mae',
          expectedAmountCents: 0,
          receivedAmountCents: 0,
          writtenOffAmountCents: 0,
          creditAmountCents: 2_000,
        },
        {
          personId: 'tio',
          expectedAmountCents: 10_000,
          receivedAmountCents: 10_000,
          writtenOffAmountCents: 0,
          creditAmountCents: 0,
        },
      ],
    );
    expect(summary.people.map((item) => [item.person.name, item.openAmountCents])).toEqual([
      ['Pai', 15_000],
      ['Mãe', -2_000],
    ]);
    expect(summary.totalOpenCents).toBe(15_000);
  });
});
