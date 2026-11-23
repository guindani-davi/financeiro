import type { ConnectionStatus, OpenFinanceConnection } from '@financeiro/shared';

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
}

export abstract class IOpenFinanceRepository {
  public abstract findCredentials(userId: string): Promise<StoredCredentials | null>;

  /** Cria ou substitui as credenciais ativas do usuário. */
  public abstract saveCredentials(
    userId: string,
    clientId: string,
    encryptedClientSecret: string,
    newId: string,
  ): Promise<StoredCredentials>;

  /** Conexões ativas do usuário. */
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
}
