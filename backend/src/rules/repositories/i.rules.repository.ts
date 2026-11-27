import type { CategoryKind, Rule, TransactionType } from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';

/** Regra como está no banco (sem a privacidade, que depende da subcategoria). */
export interface StoredRule {
  readonly rule: Omit<Rule, 'isPrivate'>;
  readonly archivedAt: string | null;
}

export interface RuleData {
  readonly ownerId: string;
  readonly name: string;
  readonly priority: number;
  readonly isActive: boolean;
  readonly conditions: Rule['conditions'];
  readonly actions: Rule['actions'];
}

/** Importada da caixa de entrada que as regras ainda podem classificar (sem itens). */
export interface InboxCandidateRow {
  readonly id: string;
  readonly accountId: string;
  readonly accountOwnerId: string | null;
  readonly amountCents: number;
  readonly description: string;
  readonly providerCategory: string | null;
  readonly counterpartyDocument: string | null;
  readonly type: TransactionType;
  readonly updatedAt: string;
}

/** O que a regra precisa saber do compromisso da ação. */
export interface RuleCommitmentInfo {
  readonly id: string;
  readonly kind: CategoryKind;
  readonly subcategoryId: string;
  readonly isActive: boolean;
}

export abstract class IRulesRepository {
  public abstract findCommitments(ids: readonly string[]): Promise<RuleCommitmentInfo[]>;

  /** Todas as não arquivadas (a visibilidade fica no serviço). */
  public abstract list(): Promise<StoredRule[]>;

  public abstract findById(id: string): Promise<StoredRule | null>;

  public abstract create(id: string, data: RuleData, audit: AuditStamp): Promise<StoredRule>;

  /** `null` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract update(
    id: string,
    data: RuleData & { readonly archived: boolean },
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<StoredRule | null>;

  /** Importadas não revisadas e sem itens nas contas do usuário. */
  public abstract inboxCandidates(userId: string): Promise<InboxCandidateRow[]>;

  /** `classify_imported_transaction`; `false` = mudou ou já foi classificada. */
  public abstract classify(
    transactionId: string,
    type: TransactionType,
    items: readonly { id: string; subcategory_id: string; amount_cents: number }[],
    reviewed: boolean,
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean>;
}
