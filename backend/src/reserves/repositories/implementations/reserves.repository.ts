import type { Reserve, ReserveLink, ReserveMonth } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { ReserveAccountInvalidException } from '../../exceptions/reserve-account-invalid/reserve-account-invalid.exception.js';
import {
  type ReserveData,
  type ReserveLinkData,
  ReserveMapper,
} from '../../mappers/reserve.mapper.js';
import { IReservesRepository } from '../i.reserves.repository.js';

const LABELS: EntityLabels = { definite: 'a reserva', indefinite: 'uma reserva com esse nome' };
const LINK_LABELS: EntityLabels = { definite: 'o vínculo', indefinite: 'um vínculo' };

const FUNCTION_ERRORS = {
  RESERVE_ACCOUNT_INVALID: () => new ReserveAccountInvalidException(),
};

@Injectable()
export class ReservesRepository extends IReservesRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: ReserveMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: ReserveMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async list(): Promise<Reserve[]> {
    const { data, error } = await this.database.client
      .from('reserves')
      .select('*')
      .order('priority')
      .order('name');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => this.mapper.toReserve(row));
  }

  public async findById(id: string): Promise<Reserve | null> {
    const { data, error } = await this.database.client
      .from('reserves')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return data ? this.mapper.toReserve(data) : null;
  }

  public async create(id: string, data: ReserveData, actorId: string): Promise<void> {
    const at = this.clock.nowIso();
    const { error } = await this.database.client.from('reserves').insert({
      id,
      ...this.mapper.toColumns(data),
      created_at: at,
      created_by: actorId,
      updated_at: at,
      updated_by: actorId,
    });
    if (error) throw toDomainException(error, LABELS);
  }

  public async update(
    id: string,
    data: ReserveData,
    archived: boolean,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean> {
    const at = this.clock.nowIso();
    const current = await this.findById(id);
    const { data: rows, error } = await this.database.client
      .from('reserves')
      .update({
        ...this.mapper.toColumns(data),
        // Arquivar mantém a data original; reativar limpa.
        archived_at: archived ? (current?.archived ? undefined : at) : null,
        updated_at: at,
        updated_by: actorId,
      })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('id');
    if (error) throw toDomainException(error, LABELS);
    return rows.length === 1;
  }

  public async listLinks(): Promise<ReserveLink[]> {
    const { data, error } = await this.database.client
      .from('reserve_accounts')
      .select('*')
      .order('valid_from', { ascending: false });
    if (error) throw toDomainException(error, LINK_LABELS);
    return data.map((row) => this.mapper.toLink(row));
  }

  public async findLink(id: string): Promise<ReserveLink | null> {
    const { data, error } = await this.database.client
      .from('reserve_accounts')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, LINK_LABELS);
    return data ? this.mapper.toLink(data) : null;
  }

  public async addLink(data: ReserveLinkData, actorId: string): Promise<void> {
    const at = this.clock.nowIso();
    const { error } = await this.database.client.from('reserve_accounts').insert({
      id: data.id,
      reserve_id: data.reserveId,
      account_id: data.accountId,
      share_kind: data.shareKind,
      share_value: data.shareValue,
      valid_from: data.validFrom,
      created_at: at,
      created_by: actorId,
      updated_at: at,
      updated_by: actorId,
    });
    if (error) throw toDomainException(error, LINK_LABELS, FUNCTION_ERRORS);
  }

  public async endLink(id: string, validTo: string, actorId: string): Promise<void> {
    const { error } = await this.database.client
      .from('reserve_accounts')
      .update({ valid_to: validTo, updated_at: this.clock.nowIso(), updated_by: actorId })
      .eq('id', id);
    if (error) throw toDomainException(error, LINK_LABELS, FUNCTION_ERRORS);
  }

  public async deleteLink(id: string): Promise<void> {
    const { error } = await this.database.client.from('reserve_accounts').delete().eq('id', id);
    if (error) throw toDomainException(error, LINK_LABELS, FUNCTION_ERRORS);
  }

  public async balancesAt(date: string): Promise<Map<string, number>> {
    const { data, error } = await this.database.client.rpc('reserve_balances_at', {
      p_date: date,
    });
    if (error) throw toDomainException(error, LABELS);
    return new Map(data.map((row) => [row.reserve_id, row.balance_cents]));
  }

  public async months(from: string, to: string): Promise<Map<string, ReserveMonth[]>> {
    const { data, error } = await this.database.client.rpc('get_reserve_months', {
      p_from: from,
      p_to: to,
    });
    if (error) throw toDomainException(error, LABELS);
    const byReserve = new Map<string, ReserveMonth[]>();
    for (const row of data) {
      const list = byReserve.get(row.reserve_id) ?? [];
      list.push({ referenceMonth: row.reference_month, balanceCents: row.balance_cents });
      byReserve.set(row.reserve_id, list);
    }
    return byReserve;
  }
}
