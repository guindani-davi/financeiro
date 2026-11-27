import {
  type OpenShare,
  type RefundLinkBody,
  RefundLinkKind,
  type RefundPurchaseItem,
} from '@financeiro/shared';

const emptyTargets = {
  splitShareId: null,
  transactionItemId: null,
  personId: null,
  incomeSubcategoryId: null,
};

/** Vínculo com só o alvo do tipo preenchido. */
export function refundLink(
  kind: RefundLinkKind,
  target: string,
  amountCents: number,
): RefundLinkBody {
  const field = {
    [RefundLinkKind.SHARE]: 'splitShareId',
    [RefundLinkKind.ITEM]: 'transactionItemId',
    [RefundLinkKind.CREDIT]: 'personId',
    [RefundLinkKind.INCOME]: 'incomeSubcategoryId',
  }[kind];
  return { ...emptyTargets, kind, amountCents, [field]: target };
}

/** O que falta distribuir de um reembolso. */
export function remainingCents(amountCents: number, links: readonly RefundLinkBody[]): number {
  return amountCents - links.reduce((sum, link) => sum + link.amountCents, 0);
}

/**
 * Distribui `amountCents` entre as partes em aberto, das mais antigas para as mais novas (UC-42),
 * até o que falta de cada uma. O que sobrar fica sem vínculo (a pessoa escolhe crédito ou receita).
 */
export function allocateToShares(
  amountCents: number,
  shares: readonly OpenShare[],
): RefundLinkBody[] {
  const links: RefundLinkBody[] = [];
  let left = amountCents;
  const ordered = [...shares].sort(
    (a, b) =>
      a.transactionDate.localeCompare(b.transactionDate) ||
      a.transactionId.localeCompare(b.transactionId) ||
      a.splitShareId.localeCompare(b.splitShareId),
  );
  for (const share of ordered) {
    if (left <= 0) break;
    const open =
      share.expectedAmountCents - share.receivedAmountCents - share.writtenOffAmountCents;
    const amount = Math.min(open, left);
    if (amount <= 0) continue;
    links.push(refundLink(RefundLinkKind.SHARE, share.splitShareId, amount));
    left -= amount;
  }
  return links;
}

/** Distribui um estorno entre os itens de uma compra, até a parte do casal não estornada (G26). */
export function allocateToItems(
  amountCents: number,
  items: readonly RefundPurchaseItem[],
): RefundLinkBody[] {
  const links: RefundLinkBody[] = [];
  let left = amountCents;
  for (const item of items) {
    if (left <= 0) break;
    const open = item.coupleAmountCents - item.refundedAmountCents;
    const amount = Math.min(open, left);
    if (amount <= 0) continue;
    links.push(refundLink(RefundLinkKind.ITEM, item.transactionItemId, amount));
    left -= amount;
  }
  return links;
}

/** Junta vínculos do mesmo alvo (somando), para gravar um por alvo. */
export function mergeLinks(links: readonly RefundLinkBody[]): RefundLinkBody[] {
  const merged = new Map<string, RefundLinkBody>();
  for (const link of links) {
    const key = [
      link.kind,
      link.splitShareId,
      link.transactionItemId,
      link.personId,
      link.incomeSubcategoryId,
    ].join(':');
    const current = merged.get(key);
    merged.set(
      key,
      current ? { ...current, amountCents: current.amountCents + link.amountCents } : { ...link },
    );
  }
  return [...merged.values()];
}
