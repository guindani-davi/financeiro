import { Money, type Rule, RuleDirection } from '@financeiro/shared';
import { TRANSACTION_TYPE_LABELS } from '../transactions/transaction-labels';

/** "Descrição contém “ifood” · saída · até R$ 100,00". */
export function conditionsText(rule: Rule, accountName: (id: string | null) => string): string {
  const c = rule.conditions;
  const parts: string[] = [];
  if (c.accountId) parts.push(`conta ${accountName(c.accountId)}`);
  if (c.descriptionContains) parts.push(`descrição contém “${c.descriptionContains}”`);
  if (c.providerCategory) parts.push(`categoria do banco “${c.providerCategory}”`);
  if (c.counterpartyDocument) parts.push(`documento ${c.counterpartyDocument}`);
  if (c.direction) parts.push(c.direction === RuleDirection.IN ? 'entrada' : 'saída');
  if (c.minAmountCents !== null && c.maxAmountCents !== null) {
    parts.push(
      `de ${Money.fromCents(c.minAmountCents).format()} a ${Money.fromCents(c.maxAmountCents).format()}`,
    );
  } else if (c.minAmountCents !== null) {
    parts.push(`a partir de ${Money.fromCents(c.minAmountCents).format()}`);
  } else if (c.maxAmountCents !== null) {
    parts.push(`até ${Money.fromCents(c.maxAmountCents).format()}`);
  }
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Despesa › Alimentação › Delivery · revisada". */
export function actionsText(
  rule: Rule,
  subcategoryName: (id: string | null) => string,
  commitmentName: (id: string | null) => string = () => 'compromisso',
): string {
  const parts: string[] = [];
  if (rule.actions.type) parts.push(TRANSACTION_TYPE_LABELS[rule.actions.type]);
  if (rule.actions.subcategoryId) parts.push(subcategoryName(rule.actions.subcategoryId));
  if (rule.actions.commitmentId) parts.push(`paga “${commitmentName(rule.actions.commitmentId)}”`);
  if (rule.actions.markReviewed) parts.push('já revisada');
  return parts.join(' · ');
}
