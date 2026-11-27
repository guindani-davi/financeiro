import type { Person, PersonReceivable, ReceivablesSummary } from '@financeiro/shared';
import type { ReceivableRow } from '../repositories/i.receivables.repository.js';

/** Esperado − recebido − baixado − crédito (UC-44). */
export function toReceivable(person: Person, row: ReceivableRow | undefined): PersonReceivable {
  const expected = row?.expectedAmountCents ?? 0;
  const received = row?.receivedAmountCents ?? 0;
  const writtenOff = row?.writtenOffAmountCents ?? 0;
  const credit = row?.creditAmountCents ?? 0;
  return {
    person,
    expectedAmountCents: expected,
    receivedAmountCents: received,
    writtenOffAmountCents: writtenOff,
    creditAmountCents: credit,
    openAmountCents: expected - received - writtenOff - credit,
  };
}

/**
 * Pessoas com algo em aberto ou crédito (as quitadas saem), as que devem primeiro e por nome. O
 * total soma só o que está em aberto: o crédito de uma pessoa não abate o que outra deve.
 */
export function summarize(
  people: readonly Person[],
  rows: readonly ReceivableRow[],
): ReceivablesSummary {
  const receivables = people
    .map((person) =>
      toReceivable(
        person,
        rows.find((row) => row.personId === person.id),
      ),
    )
    .filter((item) => item.openAmountCents !== 0)
    .sort(
      (a, b) =>
        Number(b.openAmountCents > 0) - Number(a.openAmountCents > 0) ||
        a.person.name.localeCompare(b.person.name, 'pt-BR'),
    );
  return {
    people: receivables,
    totalOpenCents: receivables.reduce((sum, item) => sum + Math.max(item.openAmountCents, 0), 0),
  };
}
