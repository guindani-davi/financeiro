import { Transaction } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { TransactionRecord } from '../models/transaction-record.js';

/**
 * Privacidade da mesada (P2, UC-17): quem não é o dono da conta não vê os itens privados.
 * Única classe com essa regra no back-end; a função SQL `list_transactions` aplica a mesma
 * regra de visibilidade às linhas (para a paginação), e os testes cobrem as duas.
 */
@Injectable()
export class AllowancePrivacyPolicy {
  /** Visível = conta do casal, conta de quem vê, sem itens ou com algum item não privado. */
  public isVisible(record: TransactionRecord, viewerId: string): boolean {
    const { items } = record.transaction;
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

  private isOwnerOrShared(record: TransactionRecord, viewerId: string): boolean {
    return record.accountOwnerId === null || record.accountOwnerId === viewerId;
  }
}
