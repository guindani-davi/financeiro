import type {
  BalanceDivergence,
  ConnectionStatus,
  OpenFinanceConnection,
  SyncRunSummary,
  SyncStatus,
} from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { CardBillRow, ImportedTransactionRow } from '../mappers/pluggy.mapper.js';

export interface StoredCredentials {
  readonly id: string;
  readonly clientId: string;
  readonly encryptedClientSecret: string;
  readonly updatedAt: string;
}

/** Conexão com o dono (o modelo público não precisa dele). */
export interface ConnectionRecord {
  readonly connection: OpenFinanceConnection;
  readonly userId: string;
  readonly archivedAt: string | null;
}

export interface NewConnectionData {
  readonly id: string;
  readonly userId: string;
  readonly externalItemId: string;
  readonly institutionId: string;
  readonly status: ConnectionStatus;
  readonly consentExpiresAt: string | null;
  readonly webhookToken: string;
}

export interface ConnectionChanges {
  readonly externalItemId?: string;
  readonly institutionId?: string;
  readonly status?: ConnectionStatus;
  readonly consentExpiresAt?: string | null;
  readonly lastError?: string | null;
  readonly archivedAt?: Date | null;
  readonly lastSyncedAt?: Date;
}

export interface UpsertCounts {
  readonly inserted: number;
  readonly updated: number;
  readonly canceled: number;
}

export interface FinishedSyncRun extends UpsertCounts {
  readonly status: SyncStatus;
  readonly divergences: readonly BalanceDivergence[];
  readonly error: string | null;
}

/** Item (com as partes) a copiar para a parcela nova da mesma compra. */
export interface InstallmentTemplateItem {
  readonly subcategoryId: string;
  readonly amountCents: number;
  readonly shares: readonly { readonly personId: string; readonly expectedAmountCents: number }[];
}

export abstract class IOpenFinanceRepository {
  /**
   * Recua o saldo inicial de `oldDate` para `newDate`, descontando o que foi importado entre as
   * duas. Devolve o novo valor; `null` = a data não é mais `oldDate`.
   */
  public abstract moveOpeningBalance(
    accountId: string,
    oldDate: string,
    newDate: string,
    audit: AuditStamp,
  ): Promise<number | null>;

  public abstract findCredentials(userId: string): Promise<StoredCredentials | null>;

  /** Cria ou substitui as credenciais ativas do usuário. */
  public abstract saveCredentials(
    userId: string,
    clientId: string,
    encryptedClientSecret: string,
    newId: string,
  ): Promise<StoredCredentials>;

  /** Conexões ativas de todos os usuários (para o cron). */
  public abstract listAllActiveConnections(): Promise<ConnectionRecord[]>;

  /** Conexões ativas do usuário, com a última sincronização. */
  public abstract listConnections(userId: string): Promise<ConnectionRecord[]>;

  public abstract findConnection(id: string): Promise<ConnectionRecord | null>;

  public abstract createConnection(
    data: NewConnectionData,
    actorId: string,
  ): Promise<ConnectionRecord>;

  /** `null` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract updateConnection(
    id: string,
    changes: ConnectionChanges,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<ConnectionRecord | null>;

  /** Estado gravado pela sincronização (sem optimistic locking: é o sistema que escreve). */
  public abstract recordSyncState(
    id: string,
    changes: ConnectionChanges,
    actorId: string,
  ): Promise<void>;

  public abstract startSyncRun(id: string, connectionId: string): Promise<void>;

  public abstract finishSyncRun(id: string, result: FinishedSyncRun): Promise<SyncRunSummary>;

  /**
   * O que a conta já recebeu do banco: se recebeu algo e a data da pendente mais antiga (que
   * precisa ser relida até sair do estado pendente).
   */
  /**
   * Itens e partes da parcela revisada mais recente da mesma compra (UC-41): mesma conta, data
   * da compra, nº de parcelas e valor. `null` se não houver.
   */
  public abstract installmentTemplate(
    accountId: string,
    purchaseDate: string,
    installmentCount: number,
    amountCents: number,
  ): Promise<InstallmentTemplateItem[] | null>;

  public abstract importState(
    accountId: string,
  ): Promise<{ hasImported: boolean; oldestPendingDate: string | null }>;

  /** `upsert_card_bills`: faturas do cartão (o banco é a fonte). Devolve quantas mudaram. */
  public abstract upsertCardBills(
    accountId: string,
    rows: readonly CardBillRow[],
    audit: AuditStamp,
  ): Promise<number>;

  /** `upsert_open_finance_transactions` (G11, G12). */
  public abstract upsertTransactions(
    accountId: string,
    rows: readonly ImportedTransactionRow[],
    windowStart: string,
    audit: AuditStamp,
  ): Promise<UpsertCounts>;
}
