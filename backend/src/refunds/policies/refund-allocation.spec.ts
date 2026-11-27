import { type OpenShare, RefundLinkKind, type RefundPurchaseItem } from '@financeiro/shared';
import {
  allocateToItems,
  allocateToShares,
  mergeLinks,
  refundLink,
  remainingCents,
} from './refund-allocation.js';

const share = (id: string, date: string, expected: number, received = 0): OpenShare => ({
  splitShareId: id,
  personId: 'pai',
  transactionId: `t-${id}`,
  transactionItemId: `i-${id}`,
  subcategoryId: 'remedios',
  transactionDate: date,
  description: 'Farmácia',
  subcategoryName: 'Remédios',
  expectedAmountCents: expected,
  receivedAmountCents: received,
  writtenOffAmountCents: 0,
});

const item = (id: string, couple: number, refunded = 0): RefundPurchaseItem => ({
  transactionId: 'compra',
  transactionItemId: id,
  transactionDate: '2031-03-01',
  description: 'Loja',
  subcategoryName: 'Casa',
  transactionAmountCents: 50_000,
  coupleAmountCents: couple,
  refundedAmountCents: refunded,
});

describe('refund-allocation', () => {
  it('monta o vínculo só com o alvo do tipo', () => {
    expect(refundLink(RefundLinkKind.CREDIT, 'pai', 100)).toEqual({
      kind: RefundLinkKind.CREDIT,
      amountCents: 100,
      splitShareId: null,
      transactionItemId: null,
      personId: 'pai',
      incomeSubcategoryId: null,
    });
  });

  it('quita as partes mais antigas primeiro e para no valor', () => {
    const links = allocateToShares(50_000, [
      share('nova', '2031-03-10', 30_000),
      share('velha', '2031-02-01', 30_000, 10_000),
    ]);
    expect(links.map((link) => [link.splitShareId, link.amountCents])).toEqual([
      ['velha', 20_000],
      ['nova', 30_000],
    ]);
  });

  it('não passa do que falta de cada parte; o resto fica sem vínculo', () => {
    const links = allocateToShares(100_000, [share('a', '2031-01-01', 30_000)]);
    expect(links).toHaveLength(1);
    expect(remainingCents(100_000, links)).toBe(70_000);
  });

  it('estorno abate os itens até a parte do casal ainda não estornada', () => {
    const links = allocateToItems(20_000, [item('x', 15_000, 5_000), item('y', 30_000)]);
    expect(links.map((link) => [link.transactionItemId, link.amountCents])).toEqual([
      ['x', 10_000],
      ['y', 10_000],
    ]);
  });

  it('junta vínculos do mesmo alvo', () => {
    expect(
      mergeLinks([
        refundLink(RefundLinkKind.SHARE, 'a', 100),
        refundLink(RefundLinkKind.SHARE, 'a', 50),
        refundLink(RefundLinkKind.CREDIT, 'pai', 10),
      ]).map((link) => link.amountCents),
    ).toEqual([150, 10]);
  });
});
