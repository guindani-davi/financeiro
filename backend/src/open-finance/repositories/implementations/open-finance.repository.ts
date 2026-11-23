import type { ConnectionStatus } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Tables } from '../../../database/types.js';
import {
  type ConnectionChanges,
  type ConnectionRecord,
  IOpenFinanceRepository,
  type NewConnectionData,
  type StoredCredentials,
} from '../i.open-finance.repository.js';

const PROVIDER = 'pluggy';
const CREDENTIALS: EntityLabels = { definite: 'as credenciais', indefinite: 'credenciais' };
const CONNECTION: EntityLabels = {
  definite: 'a conexão',
  indefinite: 'uma conexão com esse itemId',
};

@Injectable()
export class OpenFinanceRepository extends IOpenFinanceRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;

  public constructor(database: IDatabaseClient, clock: IClock) {
    super();
    this.database = database;
    this.clock = clock;
  }

  public async findCredentials(userId: string): Promise<StoredCredentials | null> {
    const { data, error } = await this.database.client
      .from('provider_credentials')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', PROVIDER)
      .is('archived_at', null)
      .maybeSingle();
    if (error) throw toDomainException(error, CREDENTIALS);
    return data ? this.toCredentials(data) : null;
  }

  public async saveCredentials(
    userId: string,
    clientId: string,
    encryptedClientSecret: string,
    newId: string,
  ): Promise<StoredCredentials> {
    const at = this.clock.nowIso();
    const current = await this.findCredentials(userId);
    const query = current
      ? this.database.client
          .from('provider_credentials')
          .update({
            client_id: clientId,
            encrypted_client_secret: encryptedClientSecret,
            updated_at: at,
            updated_by: userId,
          })
          .eq('id', current.id)
      : this.database.client.from('provider_credentials').insert({
          id: newId,
          user_id: userId,
          provider: PROVIDER,
          client_id: clientId,
          encrypted_client_secret: encryptedClientSecret,
          created_at: at,
          created_by: userId,
          updated_at: at,
          updated_by: userId,
        });
    const { data, error } = await query.select('*').single();
    if (error) throw toDomainException(error, CREDENTIALS);
    return this.toCredentials(data);
  }

  public async listConnections(userId: string): Promise<ConnectionRecord[]> {
    const { data, error } = await this.database.client
      .from('open_finance_connections')
      .select('*')
      .eq('user_id', userId)
      .is('archived_at', null)
      .order('created_at');
    if (error) throw toDomainException(error, CONNECTION);
    return data.map((row) => this.toConnection(row));
  }

  public async findConnection(id: string): Promise<ConnectionRecord | null> {
    const { data, error } = await this.database.client
      .from('open_finance_connections')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, CONNECTION);
    return data ? this.toConnection(data) : null;
  }

  public async createConnection(
    data: NewConnectionData,
    actorId: string,
  ): Promise<ConnectionRecord> {
    const at = this.clock.nowIso();
    const { data: created, error } = await this.database.client
      .from('open_finance_connections')
      .insert({
        id: data.id,
        user_id: data.userId,
        provider: PROVIDER,
        external_item_id: data.externalItemId,
        institution_id: data.institutionId,
        status: data.status,
        consent_expires_at: data.consentExpiresAt,
        webhook_token: data.webhookToken,
        created_at: at,
        created_by: actorId,
        updated_at: at,
        updated_by: actorId,
      })
      .select('*')
      .single();
    if (error) throw toDomainException(error, CONNECTION);
    return this.toConnection(created);
  }

  public async updateConnection(
    id: string,
    changes: ConnectionChanges,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<ConnectionRecord | null> {
    const at = this.clock.nowIso();
    const { data, error } = await this.database.client
      .from('open_finance_connections')
      .update({
        ...(changes.externalItemId !== undefined && { external_item_id: changes.externalItemId }),
        ...(changes.institutionId !== undefined && { institution_id: changes.institutionId }),
        ...(changes.status !== undefined && { status: changes.status }),
        ...(changes.consentExpiresAt !== undefined && {
          consent_expires_at: changes.consentExpiresAt,
        }),
        ...(changes.lastError !== undefined && { last_error: changes.lastError }),
        ...(changes.archivedAt !== undefined && {
          archived_at: changes.archivedAt?.toISOString() ?? null,
        }),
        updated_at: at,
        updated_by: actorId,
      })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('*')
      .maybeSingle();
    if (error) throw toDomainException(error, CONNECTION);
    return data ? this.toConnection(data) : null;
  }

  private toCredentials(row: Tables<'provider_credentials'>): StoredCredentials {
    return {
      id: row.id,
      clientId: row.client_id,
      encryptedClientSecret: row.encrypted_client_secret,
      updatedAt: row.updated_at,
    };
  }

  private toConnection(row: Tables<'open_finance_connections'>): ConnectionRecord {
    return {
      connection: {
        id: row.id,
        externalItemId: row.external_item_id,
        institutionId: row.institution_id,
        status: row.status as ConnectionStatus,
        consentExpiresAt: row.consent_expires_at,
        lastSyncedAt: row.last_synced_at,
        lastError: row.last_error,
        updatedAt: row.updated_at,
      },
      userId: row.user_id,
      archivedAt: row.archived_at,
    };
  }
}
