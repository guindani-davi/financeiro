import {
  type AllowanceAllocation,
  type AllowanceMonth,
  AllowanceKind,
  type AllowanceSummary,
  type AllowanceVersion,
  type PersonAllowance,
} from '@financeiro/shared';

/** Gasto da mesada de uma pessoa num mês e subcategoria (`get_allowance_spending`). */
export interface AllowanceSpendingRow {
  readonly ownerId: string;
  readonly referenceMonth: string;
  readonly subcategoryId: string;
  readonly subcategoryName: string;
  readonly totalCents: number;
}

export interface AllowancePerson {
  readonly id: string;
  readonly name: string;
}

export interface AllowanceSummaryInput {
  readonly referenceMonth: string;
  readonly viewerId: string;
  readonly people: readonly AllowancePerson[];
  readonly versions: readonly AllowanceVersion[];
  /** Do primeiro mês com mesada até `referenceMonth`. */
  readonly spending: readonly AllowanceSpendingRow[];
  /** Meses (`AAAA-MM-01`) em modo Emergência. */
  readonly emergencyMonths: ReadonlySet<string>;
  /** Destinações ativas da sobra (UC-37), de todos. */
  readonly allocations: readonly (AllowanceAllocation & { readonly userId: string })[];
}

/** Valor vigente no mês (G16); sem versão, zero. */
export function vigentAllowance(
  versions: readonly AllowanceVersion[],
  userId: string,
  kind: AllowanceKind,
  referenceMonth: string,
): number {
  return (
    versions
      .filter(
        (version) =>
          version.userId === userId && version.kind === kind && version.validFrom <= referenceMonth,
      )
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]?.amountCents ?? 0
  );
}

/** Mesada do mês: básica + extra; no modo Emergência, só a básica (UC-34). */
export function monthlyAllowance(
  versions: readonly AllowanceVersion[],
  userId: string,
  referenceMonth: string,
  emergency: boolean,
): number {
  const basic = vigentAllowance(versions, userId, AllowanceKind.BASIC, referenceMonth);
  const extra = vigentAllowance(versions, userId, AllowanceKind.EXTRA, referenceMonth);
  return basic + (emergency ? 0 : extra);
}

/** Primeiro mês com mesada da pessoa (a primeira versão), ou `null`. */
export function firstAllowanceMonth(
  versions: readonly AllowanceVersion[],
  userId: string,
): string | null {
  const months = versions
    .filter((version) => version.userId === userId)
    .map((version) => version.validFrom)
    .sort();
  return months[0] ?? null;
}

function nextMonth(month: string): string {
  const date = new Date(`${month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Mesada de cada pessoa no mês, com sobra e acumulado (UC-36). A sobra do mês que estoura é
 * zero: o estouro não desconta do acumulado (decisão de 2026-11-26). Da outra pessoa, só totais.
 */
export function allowanceSummary(input: AllowanceSummaryInput): AllowanceSummary {
  const people = [...input.people].sort((a, b) =>
    a.id === input.viewerId ? -1 : b.id === input.viewerId ? 1 : a.name.localeCompare(b.name),
  );
  return {
    referenceMonth: input.referenceMonth,
    isEmergency: input.emergencyMonths.has(input.referenceMonth),
    people: people.map((person) => personAllowance(person, input)),
  };
}

function personAllowance(person: AllowancePerson, input: AllowanceSummaryInput): PersonAllowance {
  const spentIn = (month: string) =>
    input.spending
      .filter((row) => row.ownerId === person.id && row.referenceMonth === month)
      .reduce((sum, row) => sum + row.totalCents, 0);

  const own = input.allocations.filter((allocation) => allocation.userId === person.id);
  const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
  const history: AllowanceMonth[] = [];
  const first = firstAllowanceMonth(input.versions, person.id);
  let accumulated = 0;
  if (first !== null) {
    for (let month = first; month <= input.referenceMonth; month = nextMonth(month)) {
      const allowanceCents = monthlyAllowance(
        input.versions,
        person.id,
        month,
        input.emergencyMonths.has(month),
      );
      const spentCents = spentIn(month);
      const surplusCents = Math.max(0, allowanceCents - spentCents);
      // Destinações do mês (G32); as de antes do primeiro mês contam nele.
      const allocatedCents = own
        .filter((allocation) => {
          const allocatedMonth = monthOf(allocation.allocatedOn);
          return allocatedMonth === month || (month === first && allocatedMonth < first);
        })
        .reduce((sum, allocation) => sum + allocation.amountCents, 0);
      accumulated += surplusCents - allocatedCents;
      history.push({
        referenceMonth: month,
        allowanceCents,
        spentCents,
        surplusCents,
        allocatedCents,
        accumulatedCents: accumulated,
      });
    }
  }

  const month = input.referenceMonth;
  const allowanceCents = monthlyAllowance(
    input.versions,
    person.id,
    month,
    input.emergencyMonths.has(month),
  );
  const spentCents = spentIn(month);
  const isViewer = person.id === input.viewerId;
  return {
    userId: person.id,
    name: person.name,
    isViewer,
    basicCents: vigentAllowance(input.versions, person.id, AllowanceKind.BASIC, month),
    extraCents: vigentAllowance(input.versions, person.id, AllowanceKind.EXTRA, month),
    allowanceCents,
    spentCents,
    remainingCents: allowanceCents - spentCents,
    accumulatedCents: history.at(-1)?.accumulatedCents ?? 0,
    bySubcategory: isViewer
      ? input.spending
          .filter((row) => row.ownerId === person.id && row.referenceMonth === month)
          .map((row) => ({
            subcategoryId: row.subcategoryId,
            name: row.subcategoryName,
            spentCents: row.totalCents,
          }))
          .sort((a, b) => b.spentCents - a.spentCents)
      : [],
    // A destinação é da própria mesada (P2): o outro não vê.
    allocations: isViewer
      ? own
          .filter((allocation) => monthOf(allocation.allocatedOn) <= input.referenceMonth)
          .map(({ userId: _userId, ...allocation }) => allocation)
          .sort((a, b) => b.allocatedOn.localeCompare(a.allocatedOn))
      : [],
    history: [...history].reverse(),
  };
}
