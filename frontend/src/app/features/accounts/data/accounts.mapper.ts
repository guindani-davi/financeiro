import { Account, Institution, SafeUser } from '@financeiro/shared';

/** JSON da API (sem métodos) → modelos do `@financeiro/shared`. */
export const AccountsMapper = {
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
      json.closingDay ?? null,
      json.dueDay ?? null,
    );
  },

  toInstitution(json: Institution): Institution {
    return new Institution(json.id, json.name, json.archivedAt, json.updatedAt);
  },

  toUser(json: SafeUser): SafeUser {
    return new SafeUser(json.id, json.name, json.email);
  },
};
