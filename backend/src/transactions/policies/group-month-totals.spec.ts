import { AllowancePrivacyPolicy, type MonthTotalRow } from './allowance-privacy.policy.js';

const ANA = 'user-ana';
const BIA = 'user-bia';

function row(
  categoryName: string,
  subcategoryName: string,
  ownerId: string | null,
  totalCents: number,
  isPrivate = false,
): MonthTotalRow {
  return {
    categoryId: `cat-${categoryName}`,
    categoryName,
    categoryOrder: 1,
    subcategoryId: `sub-${categoryName}-${subcategoryName}`,
    subcategoryName,
    subcategoryOrder: 1,
    isPrivate,
    ownerId,
    totalCents,
  };
}

describe('AllowancePrivacyPolicy.groupMonthTotals (painel)', () => {
  const policy = new AllowancePrivacyPolicy();
  const label = (ownerId: string) => `Mesada — ${ownerId === ANA ? 'Ana' : 'Bia'}`;
  const rows = [
    row('Alimentação', 'Mercado', ANA, 30_000),
    row('Alimentação', 'Mercado', BIA, 20_000),
    row('Alimentação', 'Delivery', null, 5_000),
    row('Mesada', 'Mesada básica', ANA, 4_000, true),
    row('Mesada', 'Mesada extra', ANA, 1_000, true),
    row('Mesada', 'Mesada básica', BIA, 7_000, true),
  ];
  const total = rows.reduce((sum, item) => sum + item.totalCents, 0);

  it('para a Bia, a mesada da Ana vira uma linha só, sem subcategorias', () => {
    const grouped = policy.groupMonthTotals(rows, BIA, label);
    const anaAllowance = grouped.find((item) => item.name === 'Mesada — Ana');
    expect(anaAllowance).toEqual({
      categoryId: null,
      name: 'Mesada — Ana',
      totalCents: 5_000,
      subcategories: [],
      isPrivateSummary: true,
      isUnclassified: false,
    });
    // A própria mesada aparece com o detalhe, na categoria normal.
    const own = grouped.find((item) => item.name === 'Mesada');
    expect(own?.subcategories).toEqual([
      { subcategoryId: 'sub-Mesada-Mesada básica', name: 'Mesada básica', totalCents: 7_000 },
    ]);
  });

  it('junta os donos na mesma subcategoria e ordena do maior para o menor', () => {
    const grouped = policy.groupMonthTotals(rows, BIA, label);
    expect(grouped[0]).toMatchObject({ name: 'Alimentação', totalCents: 55_000 });
    expect(grouped[0]?.subcategories.map((item) => item.name)).toEqual(['Mercado', 'Delivery']);
  });

  it('a soma das linhas é sempre o total real, para os dois', () => {
    for (const viewer of [ANA, BIA]) {
      const grouped = policy.groupMonthTotals(rows, viewer, label);
      expect(grouped.reduce((sum, item) => sum + item.totalCents, 0)).toBe(total);
    }
  });
});
