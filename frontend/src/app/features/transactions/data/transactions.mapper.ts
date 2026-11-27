import {
  Account,
  Attachment,
  Category,
  type PaginatedResponse,
  SafeUser,
  Subcategory,
  Transaction,
  TransactionItem,
  Transfer,
} from '@financeiro/shared';

/** JSON da API (sem métodos) → modelos do `@financeiro/shared`. */
export const TransactionsMapper = {
  toTransaction(json: Transaction): Transaction {
    return new Transaction(
      json.id,
      json.accountId,
      json.type,
      json.transactionDate,
      json.referenceMonth,
      json.amountCents,
      json.description,
      json.originalDescription,
      json.transferId,
      json.items.map(
        (item) =>
          new TransactionItem(
            item.id,
            item.subcategoryId,
            item.amountCents,
            item.notes,
            item.isPrivate,
            item.shares ?? [],
          ),
      ),
      json.updatedAt,
      json.source,
      json.bankStatus,
      json.reviewStatus,
      json.providerCategory,
      json.counterparty,
      json.installmentNumber,
      json.installmentCount,
    );
  },

  toPage(json: PaginatedResponse<Transaction>): PaginatedResponse<Transaction> {
    return { ...json, items: json.items.map(TransactionsMapper.toTransaction) };
  },

  toAccount(json: Account): Account {
    return new Account(
      json.id,
      json.ownerId,
      json.institutionId,
      json.type,
      json.nickname,
      json.openingBalanceCents,
      json.openingBalanceDate,
      json.balanceCents,
      json.archivedAt,
      json.updatedAt,
    );
  },

  toCategory(json: Category): Category {
    return new Category(
      json.id,
      json.kind,
      json.name,
      json.sortOrder,
      json.archivedAt,
      json.updatedAt,
      json.subcategories.map(
        (sub) =>
          new Subcategory(
            sub.id,
            sub.categoryId,
            sub.name,
            sub.isPrivate,
            sub.isEssential,
            sub.sortOrder,
            sub.archivedAt,
            sub.updatedAt,
          ),
      ),
    );
  },

  toTransfer(json: Transfer): Transfer {
    return new Transfer(
      json.id,
      json.fromAccountId,
      json.toAccountId,
      json.amountCents,
      json.transactionDate,
      json.referenceMonth,
      json.description,
      json.outgoingTransactionId,
      json.incomingTransactionId,
      json.updatedAt,
    );
  },

  toAttachment(json: Attachment): Attachment {
    return new Attachment(
      json.id,
      json.transactionId,
      json.fileName,
      json.mimeType,
      json.sizeBytes,
      json.createdAt,
      json.updatedAt,
    );
  },

  toUser(json: SafeUser): SafeUser {
    return new SafeUser(json.id, json.name, json.email);
  },
};
