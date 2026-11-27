import { CategoryKind, RuleDirection, TransactionType } from '@financeiro/shared';
import {
  type EngineRule,
  firstOutcome,
  normalizeText,
  type RuleCandidate,
} from './rules.engine.js';

const ANA = 'user-ana';
const BIA = 'user-bia';

const DELIVERY = { id: 'sub-delivery', kind: CategoryKind.EXPENSE, isPrivate: false };
const ALLOWANCE = { id: 'sub-allowance', kind: CategoryKind.EXPENSE, isPrivate: true };
const SALARY = { id: 'sub-salary', kind: CategoryKind.INCOME, isPrivate: false };

function rule(overrides: Partial<EngineRule> & { id: string }): EngineRule {
  return {
    ownerId: ANA,
    priority: 100,
    subcategory: null,
    commitment: null,
    ...overrides,
    conditions: {
      accountId: null,
      descriptionContains: null,
      providerCategory: null,
      counterpartyDocument: null,
      direction: null,
      minAmountCents: null,
      maxAmountCents: null,
      ...overrides.conditions,
    },
    actions: {
      type: null,
      subcategoryId: null,
      markReviewed: false,
      commitmentId: null,
      ...overrides.actions,
    },
  };
}

const candidate = (overrides: Partial<RuleCandidate> = {}): RuleCandidate => ({
  accountId: 'acc-ana',
  accountOwnerId: ANA,
  amountCents: -4_590,
  description: 'IFOOD *Restaurante São João',
  providerCategory: 'Food delivery',
  counterpartyDocument: null,
  type: TransactionType.EXPENSE,
  ...overrides,
});

describe('rules.engine', () => {
  it('normaliza maiúsculas e acentos', () => {
    expect(normalizeText('  Pão de AÇÚCAR ')).toBe('pao de acucar');
  });

  it('casa pelo texto da descrição e devolve a subcategoria como item', () => {
    const outcome = firstOutcome(
      [
        rule({
          id: 'r1',
          conditions: { descriptionContains: 'ifood' } as EngineRule['conditions'],
          actions: { subcategoryId: DELIVERY.id, markReviewed: true } as EngineRule['actions'],
          subcategory: DELIVERY,
        }),
      ],
      candidate(),
    );
    expect(outcome).toEqual({
      ruleId: 'r1',
      type: TransactionType.EXPENSE,
      subcategoryId: DELIVERY.id,
      reviewed: true,
      commitmentId: null,
    });
  });

  it('a primeira por prioridade decide; todas as condições precisam casar', () => {
    const rules = [
      rule({
        id: 'tarde',
        priority: 50,
        conditions: {
          descriptionContains: 'ifood',
          maxAmountCents: 1_000,
        } as EngineRule['conditions'],
        actions: { subcategoryId: DELIVERY.id } as EngineRule['actions'],
        subcategory: DELIVERY,
      }),
      rule({
        id: 'geral',
        priority: 200,
        conditions: { direction: RuleDirection.OUT } as EngineRule['conditions'],
        actions: { subcategoryId: DELIVERY.id } as EngineRule['actions'],
        subcategory: DELIVERY,
      }),
      rule({
        id: 'cedo',
        priority: 10,
        conditions: { providerCategory: 'food DELIVERY' } as EngineRule['conditions'],
        actions: { subcategoryId: DELIVERY.id } as EngineRule['actions'],
        subcategory: DELIVERY,
      }),
    ];
    expect(firstOutcome(rules, candidate())?.ruleId).toBe('cedo');
    expect(firstOutcome(rules.slice(0, 2), candidate())?.ruleId).toBe('geral');
  });

  it('regra que leva à mesada só vale nas contas de quem a criou', () => {
    const allowance = rule({
      id: 'mesada',
      ownerId: ANA,
      conditions: { descriptionContains: 'ifood' } as EngineRule['conditions'],
      actions: { subcategoryId: ALLOWANCE.id } as EngineRule['actions'],
      subcategory: ALLOWANCE,
    });
    expect(firstOutcome([allowance], candidate())?.subcategoryId).toBe(ALLOWANCE.id);
    expect(
      firstOutcome([allowance], candidate({ accountId: 'acc-bia', accountOwnerId: BIA })),
    ).toBeNull();
  });

  it('ignora a ação que não serve: subcategoria de receita numa saída', () => {
    const wrongKind = rule({
      id: 'r',
      conditions: { descriptionContains: 'ifood' } as EngineRule['conditions'],
      actions: { subcategoryId: SALARY.id, markReviewed: true } as EngineRule['actions'],
      subcategory: SALARY,
    });
    expect(firstOutcome([wrongKind], candidate())).toBeNull();
  });

  it('só troca o tipo; revisada só quando fica completa', () => {
    const bill = rule({
      id: 'fatura',
      conditions: { counterpartyDocument: '12.345.678/0001-90' } as EngineRule['conditions'],
      actions: {
        type: TransactionType.CARD_BILL_PAYMENT,
        markReviewed: true,
      } as EngineRule['actions'],
    });
    expect(firstOutcome([bill], candidate({ counterpartyDocument: '12.345.678/0001-90' }))).toEqual(
      {
        ruleId: 'fatura',
        type: TransactionType.CARD_BILL_PAYMENT,
        subcategoryId: null,
        reviewed: true,
        commitmentId: null,
      },
    );

    const onlyMarks = rule({
      id: 'so-marca',
      conditions: { descriptionContains: 'ifood' } as EngineRule['conditions'],
      actions: { type: TransactionType.EXPENSE, markReviewed: true } as EngineRule['actions'],
    });
    // Despesa sem subcategoria não fica completa: continua na caixa de entrada.
    expect(firstOutcome([onlyMarks], candidate())?.reviewed).toBe(false);
  });

  it('respeita entrada/saída e a faixa de valor sem sinal', () => {
    const income = rule({
      id: 'salario',
      conditions: {
        direction: RuleDirection.IN,
        minAmountCents: 100_000,
      } as EngineRule['conditions'],
      actions: { subcategoryId: SALARY.id } as EngineRule['actions'],
      subcategory: SALARY,
    });
    expect(
      firstOutcome([income], candidate({ amountCents: 500_000, type: TransactionType.INCOME })),
    ).toMatchObject({ subcategoryId: SALARY.id, type: TransactionType.INCOME });
    expect(
      firstOutcome([income], candidate({ amountCents: 50_000, type: TransactionType.INCOME })),
    ).toBeNull();
    expect(firstOutcome([income], candidate())).toBeNull();
  });

  it('ligar ao compromisso: usa o tipo e a subcategoria do compromisso e devolve o id', () => {
    const light = { id: 'sub-light', kind: CategoryKind.EXPENSE, isPrivate: false };
    const rules = [
      rule({
        id: 'r-light',
        conditions: { descriptionContains: 'enel' } as EngineRule['conditions'],
        actions: { commitmentId: 'c-light', markReviewed: true } as EngineRule['actions'],
        subcategory: light,
        commitment: { id: 'c-light', type: TransactionType.EXPENSE },
      }),
    ];
    expect(
      firstOutcome(rules, candidate({ description: 'ENEL SP', amountCents: -20_000 })),
    ).toEqual({
      ruleId: 'r-light',
      type: TransactionType.EXPENSE,
      subcategoryId: 'sub-light',
      reviewed: true,
      commitmentId: 'c-light',
    });
    // Uma entrada não paga conta de despesa.
    expect(
      firstOutcome(
        rules,
        candidate({ description: 'ENEL SP', amountCents: 20_000, type: TransactionType.INCOME }),
      ),
    ).toBeNull();
  });
});
