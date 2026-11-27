import { CategoryKind, type Rule, RuleDirection, TransactionType } from '@financeiro/shared';

/** Regra pronta para o motor: com o tipo e a privacidade da subcategoria da ação. */
export interface EngineRule {
  readonly id: string;
  readonly ownerId: string;
  readonly priority: number;
  readonly conditions: Rule['conditions'];
  readonly actions: Rule['actions'];
  /** A subcategoria da ação ou, sem ela, a do compromisso. */
  readonly subcategory: {
    readonly id: string;
    readonly kind: CategoryKind;
    readonly isPrivate: boolean;
  } | null;
  /** "Ligar ao compromisso": o tipo que a transação precisa ter para pagar a conta. */
  readonly commitment: {
    readonly id: string;
    readonly type: TransactionType.EXPENSE | TransactionType.INCOME;
  } | null;
}

/** Transação importada, como o motor a vê. */
export interface RuleCandidate {
  readonly accountId: string;
  readonly accountOwnerId: string | null;
  /** Sinal do app. */
  readonly amountCents: number;
  readonly description: string;
  readonly providerCategory: string | null;
  readonly counterpartyDocument: string | null;
  /** Tipo sugerido pela importação. */
  readonly type: TransactionType;
}

/** O que a regra decide. Sem subcategoria, `subcategoryId` é `null` e não há itens. */
export interface RuleOutcome {
  readonly ruleId: string;
  readonly type: TransactionType;
  readonly subcategoryId: string | null;
  readonly reviewed: boolean;
  /** Compromisso cuja ocorrência do mês a transação paga. */
  readonly commitmentId: string | null;
}

/** Sem diferença de maiúsculas, acentos e espaços nas pontas. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function matches(rule: EngineRule, candidate: RuleCandidate): boolean {
  const c = rule.conditions;
  const absolute = Math.abs(candidate.amountCents);
  // Regra que leva à mesada só vale nas contas de quem a criou.
  if (rule.subcategory?.isPrivate && candidate.accountOwnerId !== rule.ownerId) return false;
  if (c.accountId !== null && c.accountId !== candidate.accountId) return false;
  if (
    c.descriptionContains !== null &&
    !normalizeText(candidate.description).includes(normalizeText(c.descriptionContains))
  ) {
    return false;
  }
  if (
    c.providerCategory !== null &&
    normalizeText(candidate.providerCategory ?? '') !== normalizeText(c.providerCategory)
  ) {
    return false;
  }
  if (
    c.counterpartyDocument !== null &&
    (candidate.counterpartyDocument ?? '').replace(/\s/g, '') !==
      c.counterpartyDocument.replace(/\s/g, '')
  ) {
    return false;
  }
  if (c.direction === RuleDirection.IN && candidate.amountCents <= 0) return false;
  if (c.direction === RuleDirection.OUT && candidate.amountCents >= 0) return false;
  if (c.minAmountCents !== null && absolute < c.minAmountCents) return false;
  if (c.maxAmountCents !== null && absolute > c.maxAmountCents) return false;
  return true;
}

/** `null` quando a ação não serve para esta transação (ex.: despesa num valor que entra). */
function outcomeOf(rule: EngineRule, candidate: RuleCandidate): RuleOutcome | null {
  const type = rule.actions.type ?? rule.commitment?.type ?? candidate.type;
  if (rule.commitment && type !== rule.commitment.type) return null;
  if (type === TransactionType.EXPENSE && candidate.amountCents >= 0) return null;
  if (type === TransactionType.INCOME && candidate.amountCents <= 0) return null;

  const takesItems = type === TransactionType.EXPENSE || type === TransactionType.INCOME;
  const subcategoryFits =
    rule.subcategory !== null && takesItems && rule.subcategory.kind.toString() === type.toString();
  if (rule.subcategory !== null && !subcategoryFits) return null;

  const complete = takesItems ? subcategoryFits : true;
  return {
    ruleId: rule.id,
    type,
    subcategoryId: subcategoryFits ? rule.subcategory!.id : null,
    reviewed: rule.actions.markReviewed && complete,
    commitmentId: rule.commitment?.id ?? null,
  };
}

/** A primeira regra (por prioridade) que casa e cuja ação serve decide (UC-22). */
export function firstOutcome(
  rules: readonly EngineRule[],
  candidate: RuleCandidate,
): RuleOutcome | null {
  for (const rule of [...rules].sort((a, b) => a.priority - b.priority)) {
    if (!matches(rule, candidate)) continue;
    const outcome = outcomeOf(rule, candidate);
    if (outcome) return outcome;
  }
  return null;
}
