import { AllowanceKind, type AllowanceVersion } from '@financeiro/shared';
import { type AllowanceSummaryInput, allowanceSummary, monthlyAllowance } from './allowances.js';

const versions: AllowanceVersion[] = [
  { userId: 'me', kind: AllowanceKind.BASIC, validFrom: '2026-09-01', amountCents: 50_000 },
  { userId: 'me', kind: AllowanceKind.EXTRA, validFrom: '2026-09-01', amountCents: 20_000 },
  { userId: 'me', kind: AllowanceKind.BASIC, validFrom: '2026-11-01', amountCents: 60_000 },
  { userId: 'partner', kind: AllowanceKind.BASIC, validFrom: '2026-10-01', amountCents: 40_000 },
];

const input = (overrides: Partial<AllowanceSummaryInput> = {}): AllowanceSummaryInput => ({
  referenceMonth: '2026-11-01',
  viewerId: 'me',
  people: [
    { id: 'partner', name: 'Josy' },
    { id: 'me', name: 'Davi' },
  ],
  versions,
  spending: [
    // Setembro: gastou 50 de 70 → sobra 20.
    {
      ownerId: 'me',
      referenceMonth: '2026-09-01',
      subcategoryId: 's-basic',
      subcategoryName: 'Mesada básica',
      totalCents: 50_000,
    },
    // Outubro: gastou 90 de 70 → estourou, sobra 0 (não desconta).
    {
      ownerId: 'me',
      referenceMonth: '2026-10-01',
      subcategoryId: 's-extra',
      subcategoryName: 'Mesada extra',
      totalCents: 90_000,
    },
    // Novembro: 30 + 10 de 80.
    {
      ownerId: 'me',
      referenceMonth: '2026-11-01',
      subcategoryId: 's-basic',
      subcategoryName: 'Mesada básica',
      totalCents: 30_000,
    },
    {
      ownerId: 'me',
      referenceMonth: '2026-11-01',
      subcategoryId: 's-extra',
      subcategoryName: 'Mesada extra',
      totalCents: 10_000,
    },
    {
      ownerId: 'partner',
      referenceMonth: '2026-11-01',
      subcategoryId: 's-basic',
      subcategoryName: 'Mesada básica',
      totalCents: 15_000,
    },
  ],
  emergencyMonths: new Set(),
  allocations: [],
  ...overrides,
});

describe('allowances', () => {
  it('mesada do mês: básica + extra; em Emergência, só a básica', () => {
    expect(monthlyAllowance(versions, 'me', '2026-11-01', false)).toBe(80_000);
    expect(monthlyAllowance(versions, 'me', '2026-11-01', true)).toBe(60_000);
    expect(monthlyAllowance(versions, 'me', '2026-08-01', false)).toBe(0);
  });

  it('sobra zera no estouro e o acumulado soma as sobras (decisão de 2026-11-26)', () => {
    const me = allowanceSummary(input()).people[0]!;
    expect(me.isViewer).toBe(true);
    expect(me.history).toEqual([
      {
        referenceMonth: '2026-11-01',
        allowanceCents: 80_000,
        spentCents: 40_000,
        surplusCents: 40_000,
        allocatedCents: 0,
        accumulatedCents: 60_000,
      },
      {
        referenceMonth: '2026-10-01',
        allowanceCents: 70_000,
        spentCents: 90_000,
        surplusCents: 0,
        allocatedCents: 0,
        accumulatedCents: 20_000,
      },
      {
        referenceMonth: '2026-09-01',
        allowanceCents: 70_000,
        spentCents: 50_000,
        surplusCents: 20_000,
        allocatedCents: 0,
        accumulatedCents: 20_000,
      },
    ]);
    expect(me).toMatchObject({
      basicCents: 60_000,
      extraCents: 20_000,
      allowanceCents: 80_000,
      spentCents: 40_000,
      remainingCents: 40_000,
      accumulatedCents: 60_000,
    });
    expect(me.bySubcategory.map((item) => item.name)).toEqual(['Mesada básica', 'Mesada extra']);
  });

  it('a destinação sai do acumulado no mês em que foi feita e só quem destinou a vê (UC-37)', () => {
    const allocation = {
      id: 'a1',
      userId: 'me',
      reserveId: 'r1',
      reserveName: 'Emergência',
      investmentMovementId: 'm1',
      amountCents: 15_000,
      allocatedOn: '2026-10-20',
    };
    const summary = allowanceSummary(input({ allocations: [allocation] }));
    const me = summary.people[0]!;
    expect(me.history.map((month) => [month.allocatedCents, month.accumulatedCents])).toEqual([
      [0, 45_000],
      [15_000, 5_000],
      [0, 20_000],
    ]);
    expect(me.accumulatedCents).toBe(45_000);
    expect(me.allocations).toEqual([
      {
        id: 'a1',
        reserveId: 'r1',
        reserveName: 'Emergência',
        investmentMovementId: 'm1',
        amountCents: 15_000,
        allocatedOn: '2026-10-20',
      },
    ]);
    const partnerView = allowanceSummary(
      input({ viewerId: 'partner', allocations: [allocation] }),
    ).people.find((person) => person.userId === 'me')!;
    expect(partnerView.allocations).toEqual([]);
    expect(partnerView.accumulatedCents).toBe(45_000);
  });

  it('da outra pessoa, só os totais (P2)', () => {
    const partner = allowanceSummary(input()).people[1]!;
    expect(partner).toMatchObject({
      name: 'Josy',
      isViewer: false,
      allowanceCents: 40_000,
      spentCents: 15_000,
      bySubcategory: [],
    });
  });

  it('no modo Emergência, a extra sai da mesada do mês', () => {
    const me = allowanceSummary(input({ emergencyMonths: new Set(['2026-11-01']) })).people[0]!;
    expect(me.allowanceCents).toBe(60_000);
    expect(me.remainingCents).toBe(20_000);
  });
});
