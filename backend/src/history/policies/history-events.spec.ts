import { HistoryAction } from '@financeiro/shared';
import { type AuditRow, historyEvents } from './history-events.js';

const lookups = {
  userName: (id: string) => (id === 'u1' ? 'Davi' : 'Josy'),
  accountName: () => 'Conta casal',
  subcategoryName: (id: string) => (id === 'market' ? 'Mercado' : 'Delivery'),
};

let next = 1;
const row = (overrides: Partial<AuditRow>): AuditRow => ({
  id: next++,
  tableName: 'transactions',
  recordId: 't1',
  operation: 'insert',
  userId: 'u1',
  occurredAt: '2026-11-30T10:00:00Z',
  oldData: null,
  newData: null,
  ...overrides,
});

const tx = {
  description: 'Feira',
  amount_cents: -1500,
  transaction_date: '2026-11-29',
  reference_month: '2026-11-01',
  account_id: 'acc',
  type: 'expense',
  archived_at: null,
  updated_at: 'x',
};
const item = { transaction_id: 't1', subcategory_id: 'market', amount_cents: 1500, notes: null };
const roots = new Set(['transactions']);

describe('historyEvents', () => {
  it('criação: o lançamento campo a campo e o item pelo título, num evento só', () => {
    const events = historyEvents(
      // Mesma gravação: o item foi gravado depois, mas vem mais recente primeiro do banco.
      [
        row({ tableName: 'transaction_items', newData: item, id: 11 }),
        row({ newData: tx, id: 10 }),
      ],
      roots,
      lookups,
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ userName: 'Davi', action: HistoryAction.CREATED });
    expect(events[0]!.changes[0]).toEqual({ subject: 'Descrição', before: null, after: 'Feira' });
    expect(events[0]!.changes).toContainEqual({
      subject: 'Competência',
      before: null,
      after: '11/2026',
    });
    expect(events[0]!.changes.at(-1)).toEqual({
      subject: 'Item Mercado',
      before: null,
      after: expect.stringMatching(/Subcategoria: Mercado · Valor: R\$\s*15,00/),
    });
  });

  it('alteração: só os campos que mudaram, com antes e depois; o item pelo título', () => {
    const events = historyEvents(
      [
        row({
          operation: 'update',
          tableName: 'transaction_items',
          occurredAt: '2026-11-30T11:00:00Z',
          oldData: item,
          newData: { ...item, subcategory_id: 'delivery' },
        }),
        row({
          operation: 'update',
          occurredAt: '2026-11-30T11:00:00Z',
          oldData: tx,
          newData: { ...tx, description: 'Feira grande', updated_at: 'y' },
        }),
      ],
      roots,
      lookups,
    );
    expect(events).toEqual([
      {
        occurredAt: '2026-11-30T11:00:00Z',
        userName: 'Davi',
        action: HistoryAction.UPDATED,
        changes: [
          { subject: 'Descrição', before: 'Feira', after: 'Feira grande' },
          { subject: 'Item Mercado · Subcategoria', before: 'Mercado', after: 'Delivery' },
        ],
      },
    ]);
  });

  it('arquivar é excluir; momentos diferentes são eventos diferentes', () => {
    const events = historyEvents(
      [
        row({
          operation: 'update',
          userId: 'u2',
          occurredAt: '2026-11-30T12:00:00Z',
          oldData: tx,
          newData: { ...tx, archived_at: '2026-11-30T12:00:00Z' },
        }),
        row({ newData: tx }),
      ],
      roots,
      lookups,
    );
    expect(events.map((event) => [event.userName, event.action])).toEqual([
      ['Josy', HistoryAction.DELETED],
      ['Davi', HistoryAction.CREATED],
    ]);
  });

  it('a edição que regrava o item (exclui e insere de novo) não aparece se nada mudou', () => {
    const events = historyEvents(
      [
        // A exclusão fica com o updated_by antigo (Davi); a gravação é da Josy.
        row({
          tableName: 'transaction_items',
          operation: 'insert',
          userId: 'u2',
          recordId: 'i1',
          newData: item,
        }),
        row({
          tableName: 'transaction_items',
          operation: 'delete',
          userId: 'u1',
          recordId: 'i1',
          oldData: item,
        }),
        row({
          operation: 'update',
          userId: 'u2',
          oldData: tx,
          newData: { ...tx, description: 'Feira grande' },
        }),
      ],
      roots,
      lookups,
    );
    expect(events).toEqual([
      {
        occurredAt: '2026-11-30T10:00:00Z',
        userName: 'Josy',
        action: HistoryAction.UPDATED,
        changes: [{ subject: 'Descrição', before: 'Feira', after: 'Feira grande' }],
      },
    ]);
  });

  it('só o carimbo mudou: o evento some', () => {
    const events = historyEvents(
      [row({ operation: 'update', oldData: tx, newData: { ...tx, updated_at: 'z' } })],
      roots,
      lookups,
    );
    expect(events).toEqual([]);
  });

  it('conta: dono nulo é o Casal; filho excluído aparece com o antes', () => {
    const events = historyEvents(
      [
        row({
          tableName: 'investment_snapshots',
          operation: 'delete',
          oldData: { snapshot_date: '2026-10-31', balance_cents: 152_000 },
        }),
      ],
      new Set(),
      lookups,
    );
    // Sem registro principal e tudo removido: "excluiu".
    expect(events[0]!.action).toBe(HistoryAction.DELETED);
    expect(events[0]!.changes).toEqual([
      {
        subject: 'Retrato de 31/10/2026',
        before: expect.stringMatching(/Saldo: R\$\s*1\.520,00/),
        after: null,
      },
    ]);
    const account = historyEvents(
      [
        row({
          tableName: 'accounts',
          newData: { nickname: 'Casa', owner_id: null, type: 'checking' },
        }),
      ],
      new Set(['accounts']),
      lookups,
    );
    expect(account[0]!.changes).toContainEqual({ subject: 'Dono', before: null, after: 'Casal' });
  });
});
