import { BankStatus, type CategoryTotal, ReviewStatus, Transaction } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { TransactionRecord } from '../models/transaction-record.js';

/** Uma linha de `get_month_totals`: total de uma subcategoria para um dono de conta. */
export interface MonthTotalRow {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly categoryOrder: number;
  readonly subcategoryId: string;
  readonly subcategoryName: string;
  readonly subcategoryOrder: number;
  readonly isPrivate: boolean;
  /** `null` = conta do casal. */
  readonly ownerId: string | null;
  readonly totalCents: number;
  /** Parte de `totalCents` que passou por contas de benefício. */
  readonly benefitCents: number;
}

/**
 * `get_month_totals` separa benefício e bolso em duas linhas; aqui viram uma só por
 * subcategoria e dono, com `benefitCents` (UC-45).
 */
export function mergeBenefitRows<T extends MonthTotalRow>(
  rows: readonly (Omit<T, 'benefitCents'> & { readonly isBenefit: boolean })[],
): T[] {
  const merged = new Map<string, T>();
  for (const { isBenefit, ...row } of rows) {
    const key = `${row.subcategoryId}:${row.ownerId ?? ''}`;
    const current = merged.get(key);
    const benefit = isBenefit ? row.totalCents : 0;
    merged.set(
      key,
      (current
        ? {
            ...current,
            totalCents: current.totalCents + row.totalCents,
            benefitCents: current.benefitCents + benefit,
          }
        : { ...row, benefitCents: benefit }) as T,
    );
  }
  return [...merged.values()];
}

/**
 * Privacidade da mesada (P2, UC-17): quem não é o dono da conta não vê os itens privados.
 * Única classe com essa regra no back-end; a função SQL `list_transactions` aplica a mesma
 * regra de visibilidade às linhas (para a paginação), e os testes cobrem as duas.
 */
@Injectable()
export class AllowancePrivacyPolicy {
  /**
   * Visível = conta do casal, conta de quem vê, sem itens ou com algum item não privado. A
   * cancelada pelo banco some para todos; a importada não revisada, para quem não é o dono (G13).
   */
  public isVisible(record: TransactionRecord, viewerId: string): boolean {
    const { items, bankStatus, reviewStatus } = record.transaction;
    if (bankStatus === BankStatus.CANCELED) return false;
    if (reviewStatus === ReviewStatus.PENDING && !this.isOwnerOrShared(record, viewerId)) {
      return false;
    }
    return (
      this.isOwnerOrShared(record, viewerId) ||
      items.length === 0 ||
      items.some((item) => !item.isPrivate)
    );
  }

  /**
   * O que quem vê pode receber: sem os itens privados de outro dono e com o valor recalculado
   * pela soma dos itens visíveis, sem indicar que existia outra parte.
   */
  public redact(record: TransactionRecord, viewerId: string): Transaction {
    const transaction = record.transaction;
    if (this.isOwnerOrShared(record, viewerId)) {
      return transaction;
    }
    const visibleItems = transaction.items.filter((item) => !item.isPrivate);
    if (visibleItems.length === transaction.items.length) {
      return transaction;
    }
    const visibleTotal = visibleItems.reduce((sum, item) => sum + item.amountCents, 0);
    return new Transaction(
      transaction.id,
      transaction.accountId,
      transaction.type,
      transaction.transactionDate,
      transaction.referenceMonth,
      Math.sign(transaction.amountCents) * visibleTotal,
      transaction.description,
      transaction.originalDescription,
      transaction.transferId,
      visibleItems,
      transaction.updatedAt,
      transaction.source,
      transaction.bankStatus,
      transaction.reviewStatus,
      transaction.providerCategory,
      transaction.counterparty,
      transaction.installmentNumber,
      transaction.installmentCount,
    );
  }

  /**
   * Comprovantes mostram a compra inteira: quem não é o dono da conta só os vê se a transação
   * não tiver nenhum item privado (UC-15).
   */
  public canSeeAttachments(record: TransactionRecord, viewerId: string): boolean {
    return (
      this.isOwnerOrShared(record, viewerId) ||
      record.transaction.items.every((item) => !item.isPrivate)
    );
  }

  /**
   * Agrupa os totais do mês por categoria para quem vê. Os itens privados de outro dono viram
   * uma linha só por dono ("Mesada — Josy"), sem subcategoria (UC-60). A soma das linhas é
   * sempre o total real, para o saldo do mês do casal bater.
   */
  public groupMonthTotals(
    rows: readonly MonthTotalRow[],
    viewerId: string,
    privateLabel: (ownerId: string) => string,
  ): CategoryTotal[] {
    const categories = new Map<string, CategoryTotal & { order: number }>();
    const summaries = new Map<string, CategoryTotal>();

    for (const row of rows) {
      if (row.isPrivate && row.ownerId !== null && row.ownerId !== viewerId) {
        const summary = summaries.get(row.ownerId) ?? {
          categoryId: null,
          name: privateLabel(row.ownerId),
          totalCents: 0,
          benefitCents: 0,
          subcategories: [],
          isPrivateSummary: true,
          isUnclassified: false,
        };
        summary.totalCents += row.totalCents;
        summary.benefitCents += row.benefitCents;
        summaries.set(row.ownerId, summary);
        continue;
      }

      const category = categories.get(row.categoryId) ?? {
        categoryId: row.categoryId,
        name: row.categoryName,
        totalCents: 0,
        benefitCents: 0,
        subcategories: [],
        isPrivateSummary: false,
        isUnclassified: false,
        order: row.categoryOrder,
      };
      category.totalCents += row.totalCents;
      category.benefitCents += row.benefitCents;
      const subcategory = category.subcategories.find(
        (candidate) => candidate.subcategoryId === row.subcategoryId,
      );
      if (subcategory) {
        subcategory.totalCents += row.totalCents;
      } else {
        category.subcategories.push({
          subcategoryId: row.subcategoryId,
          name: row.subcategoryName,
          totalCents: row.totalCents,
        });
      }
      categories.set(row.categoryId, category);
    }

    const byTotal = (a: CategoryTotal, b: CategoryTotal) => b.totalCents - a.totalCents;
    return [
      ...[...categories.values()].map(({ order: _order, ...category }) => ({
        ...category,
        subcategories: [...category.subcategories].sort((a, b) => b.totalCents - a.totalCents),
      })),
      ...summaries.values(),
    ].sort(byTotal);
  }

  private isOwnerOrShared(record: TransactionRecord, viewerId: string): boolean {
    return record.accountOwnerId === null || record.accountOwnerId === viewerId;
  }
}
