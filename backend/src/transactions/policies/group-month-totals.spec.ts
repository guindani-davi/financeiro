import {
  AllowancePrivacyPolicy,
  mergeBenefitRows,
  type MonthTotalRow,
} from './allowance-privacy.policy.js';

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
    benefitCents: 0,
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
      benefitCents: 0,
      subcategories: [],
      isPrivateSummary: true,
      order: Number.MAX_SAFE_INTEGER,
    });
    // A própria mesada aparece com o detalhe, na categoria normal.
    const own = grouped.find((item) => item.name === 'Mesada');
    expect(own?.subcategories).toEqual([
      {
        subcategoryId: 'sub-Mesada-Mesada básica',
        name: 'Mesada básica',
        totalCents: 7_000,
        benefitCents: 0,
        order: 1,
      },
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

  it('junta benefício e bolso numa linha só por subcategoria e dono (UC-45)', () => {
    const merged = mergeBenefitRows([
      { ...row('Alimentação', 'Mercado', ANA, 150_000), isBenefit: true },
      { ...row('Alimentação', 'Mercado', ANA, 30_000), isBenefit: false },
      { ...row('Alimentação', 'Mercado', BIA, 10_000), isBenefit: false },
    ]);
    expect(merged.map((item) => [item.ownerId, item.totalCents, item.benefitCents])).toEqual([
      [ANA, 180_000, 150_000],
      [BIA, 10_000, 0],
    ]);
    const [food] = policy.groupMonthTotals(merged, ANA, label);
    expect(food).toMatchObject({ totalCents: 190_000, benefitCents: 150_000 });
    // O benefício também por subcategoria, para o gráfico empilhado do Início.
    expect(food?.subcategories).toEqual([
      expect.objectContaining({ name: 'Mercado', totalCents: 190_000, benefitCents: 150_000 }),
    ]);
  });

  it('leva a ordem das Configurações (categoria e subcategoria)', () => {
    const grouped = policy.groupMonthTotals(
      [
        { ...row('Moradia', 'Aluguel', ANA, 100_000), categoryOrder: 1, subcategoryOrder: 2 },
        { ...row('Lazer', 'Cinema', ANA, 9_000), categoryOrder: 7, subcategoryOrder: 3 },
      ],
      ANA,
      label,
    );
    expect(grouped.map((item) => [item.name, item.order])).toEqual([
      ['Moradia', 1],
      ['Lazer', 7],
    ]);
    expect(grouped[1]?.subcategories[0]?.order).toBe(3);
  });
});
