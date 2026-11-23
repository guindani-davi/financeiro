import type { Account } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Tables } from '../../../database/types.js';
import {
  type AccountChanges,
  AccountMapper,
  type NewAccountData,
  type ProviderLink,
} from '../../mappers/account.mapper.js';
import { AccountLinkOwnerMismatchException } from '../../exceptions/account-link-owner-mismatch/account-link-owner-mismatch.exception.js';
import { IAccountsRepository } from '../i.accounts.repository.js';

const LABELS: EntityLabels = { definite: 'a conta', indefinite: 'uma conta com esse apelido' };

const FUNCTION_ERRORS = {
  ACCOUNT_LINK_OWNER_MISMATCH: () => new AccountLinkOwnerMismatchException(),
};

@Injectable()
export class AccountsRepository extends IAccountsRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: AccountMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: AccountMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async list(): Promise<Account[]> {
    const { data, error } = await this.database.client
      .from('accounts')
      .select('*')
      .order('nickname');
    if (error) throw toDomainException(error, LABELS);
    const balances = await this.balances();
    return data.map((row) => this.toModel(row, balances));
  }

  public async findById(id: Account['id']): Promise<Account | null> {
    const { data, error } = await this.database.client
      .from('accounts')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.toModel(data, await this.balances()) : null;
  }

  public async create(data: NewAccountData, actorId: string): Promise<Account> {
    const row = this.mapper.toInsert(data, { at: this.clock.nowIso(), by: actorId });
    const { data: created, error } = await this.database.client
      .from('accounts')
      .insert(row)
      .select('*')
      .single();
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return this.toModel(created, await this.balances());
  }

  public async listProviderLinks(
    connectionId: string,
  ): Promise<{ accountId: string; externalId: string }[]> {
    const { data, error } = await this.database.client
      .from('accounts')
      .select('id, external_id')
      .eq('connection_id', connectionId)
      .is('archived_at', null);
    if (error) throw toDomainException(error, LABELS);
    return data.flatMap((row) =>
      row.external_id ? [{ accountId: row.id, externalId: row.external_id }] : [],
    );
  }

  public async setProviderLink(
    id: Account['id'],
    link: ProviderLink | null,
    actorId: string,
  ): Promise<Account> {
    const at = this.clock.nowIso();
    const { data, error } = await this.database.client
      .from('accounts')
      .update({
        source: link ? 'open_finance' : 'manual',
        connection_id: link?.connectionId ?? null,
        external_id: link?.externalId ?? null,
        updated_at: at,
        updated_by: actorId,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return this.toModel(data, await this.balances());
  }

  public async earliestTransactionDate(id: Account['id']): Promise<string | null> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select('transaction_date')
      .eq('account_id', id)
      .is('archived_at', null)
      .order('transaction_date')
      .limit(1)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data?.transaction_date ?? null;
  }

  public async update(
    id: Account['id'],
    changes: AccountChanges,
    expectedUpdatedAt: Account['updatedAt'],
    actorId: string,
  ): Promise<Account | null> {
    const row = this.mapper.toUpdate(changes, { at: this.clock.nowIso(), by: actorId });
    const { data, error } = await this.database.client
      .from('accounts')
      .update(row)
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('*')
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.toModel(data, await this.balances()) : null;
  }

  /** Saldo atual de todas as contas (poucas: cabe numa chamada só). */
  private async balances(): Promise<Map<string, number>> {
    const { data, error } = await this.database.client.rpc('get_account_balances');
    if (error) throw toDomainException(error, LABELS);
    return new Map(data.map((row) => [row.account_id, row.balance_cents]));
  }

  private toModel(row: Tables<'accounts'>, balances: Map<string, number>): Account {
    return this.mapper.toModel(row, balances.get(row.id) ?? row.opening_balance_cents);
  }
}
