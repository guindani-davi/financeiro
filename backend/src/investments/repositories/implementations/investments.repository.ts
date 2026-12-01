import type { InvestmentMovement, InvestmentSnapshot } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json } from '../../../database/types.js';
import { InvestmentMapper, type InvestmentMovementData } from '../../mappers/investment.mapper.js';
import type { InvestmentMonthRow } from '../../policies/investment-yield.js';
import { IInvestmentsRepository } from '../i.investments.repository.js';

const SNAPSHOT_LABELS: EntityLabels = { definite: 'o retrato', indefinite: 'um retrato' };
const MOVEMENT_LABELS: EntityLabels = { definite: 'o movimento', indefinite: 'um movimento' };

@Injectable()
export class InvestmentsRepository extends IInvestmentsRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;
  private readonly mapper: InvestmentMapper;

  public constructor(database: IDatabaseClient, clock: IClock, mapper: InvestmentMapper) {
    super();
    this.database = database;
    this.clock = clock;
    this.mapper = mapper;
  }

  public async balances(accountIds: readonly string[]): Promise<Map<string, number>> {
    const { data, error } = await this.database.client.rpc('get_account_balances');
    if (error) throw toDomainException(error, SNAPSHOT_LABELS);
    const wanted = new Set(accountIds);
    return new Map(
      data
        .filter((row) => wanted.has(row.account_id))
        .map((row) => [row.account_id, row.balance_cents]),
    );
  }

  public async lastSnapshotDates(accountIds: readonly string[]): Promise<Map<string, string>> {
    const dates = new Map<string, string>();
    if (accountIds.length === 0) return dates;
    const { data, error } = await this.database.client
      .from('investment_snapshots')
      .select('account_id, snapshot_date')
      .in('account_id', [...accountIds])
      .order('snapshot_date', { ascending: false });
    if (error) throw toDomainException(error, SNAPSHOT_LABELS);
    for (const row of data) {
      if (!dates.has(row.account_id)) dates.set(row.account_id, row.snapshot_date);
    }
    return dates;
  }

  public async withSnapshotBetween(
    accountIds: readonly string[],
    from: string,
    to: string,
  ): Promise<Set<string>> {
    if (accountIds.length === 0) return new Set();
    const { data, error } = await this.database.client
      .from('investment_snapshots')
      .select('account_id')
      .in('account_id', [...accountIds])
      .gte('snapshot_date', from)
      .lte('snapshot_date', to);
    if (error) throw toDomainException(error, SNAPSHOT_LABELS);
    return new Set(data.map((row) => row.account_id));
  }

  public async months(from: string, to: string): Promise<InvestmentMonthRow[]> {
    const { data, error } = await this.database.client.rpc('get_investment_months', {
      p_from: from,
      p_to: to,
    });
    if (error) throw toDomainException(error, SNAPSHOT_LABELS);
    return data.map((row) => this.mapper.toMonthRow(row));
  }

  public async listSnapshots(accountId: string): Promise<InvestmentSnapshot[]> {
    const { data, error } = await this.database.client
      .from('investment_snapshots')
      .select('*')
      .eq('account_id', accountId)
      .order('snapshot_date', { ascending: false });
    if (error) throw toDomainException(error, SNAPSHOT_LABELS);
    return data.map((row) => this.mapper.toSnapshot(row));
  }

  public async saveSnapshot(
    id: string,
    accountId: string,
    snapshotDate: string,
    balanceCents: number,
    actorId: string,
  ): Promise<InvestmentSnapshot> {
    const audit = this.stamp(actorId);
    const { data: updated, error: updateError } = await this.database.client
      .from('investment_snapshots')
      .update({ balance_cents: balanceCents, updated_at: audit.at, updated_by: audit.by })
      .eq('account_id', accountId)
      .eq('snapshot_date', snapshotDate)
      .select('*');
    if (updateError) throw toDomainException(updateError, SNAPSHOT_LABELS);
    if (updated[0]) return this.mapper.toSnapshot(updated[0]);

    const { data, error } = await this.database.client
      .from('investment_snapshots')
      .insert({
        id,
        account_id: accountId,
        snapshot_date: snapshotDate,
        balance_cents: balanceCents,
        created_at: audit.at,
        created_by: audit.by,
        updated_at: audit.at,
        updated_by: audit.by,
      })
      .select('*')
      .single();
    if (error) throw toDomainException(error, SNAPSHOT_LABELS);
    return this.mapper.toSnapshot(data);
  }

  public async deleteSnapshot(accountId: string, id: string): Promise<boolean> {
    const { data, error } = await this.database.client
      .from('investment_snapshots')
      .delete()
      .eq('id', id)
      .eq('account_id', accountId)
      .select('id');
    if (error) throw toDomainException(error, SNAPSHOT_LABELS);
    return data.length === 1;
  }

  public async listMovements(accountId: string): Promise<InvestmentMovement[]> {
    const { data, error } = await this.database.client
      .from('investment_movements')
      .select('*')
      .eq('account_id', accountId)
      .is('archived_at', null)
      .order('movement_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw toDomainException(error, MOVEMENT_LABELS);

    const transferIds = data.flatMap((row) => (row.transfer_id ? [row.transfer_id] : []));
    const counterparts = new Map<string, string>();
    if (transferIds.length > 0) {
      const { data: legs, error: legsError } = await this.database.client
        .from('transactions')
        .select('transfer_id, account_id')
        .in('transfer_id', transferIds)
        .neq('account_id', accountId);
      if (legsError) throw toDomainException(legsError, MOVEMENT_LABELS);
      for (const leg of legs) {
        if (leg.transfer_id) counterparts.set(leg.transfer_id, leg.account_id);
      }
    }
    return data.map((row) =>
      this.mapper.toMovement(
        row,
        row.transfer_id ? (counterparts.get(row.transfer_id) ?? null) : null,
      ),
    );
  }

  public async createMovement(data: InvestmentMovementData, actorId: string): Promise<void> {
    const rows = this.mapper.toMovementRows(data, this.stamp(actorId));
    const { error } = await this.database.client.rpc('create_investment_movement', {
      p_movement: rows.movement as Json,
      ...(rows.outgoing && {
        p_outgoing: rows.outgoing as Json,
        p_incoming: rows.incoming as Json,
      }),
    });
    if (error) throw toDomainException(error, MOVEMENT_LABELS);
  }

  public async archiveMovement(accountId: string, id: string, actorId: string): Promise<boolean> {
    const { data: found, error: findError } = await this.database.client
      .from('investment_movements')
      .select('id')
      .eq('id', id)
      .eq('account_id', accountId)
      .is('archived_at', null);
    if (findError) throw toDomainException(findError, MOVEMENT_LABELS);
    if (found.length === 0) return false;

    const audit = this.stamp(actorId);
    const { error } = await this.database.client.rpc('archive_investment_movement', {
      p_id: id,
      p_at: audit.at,
      p_by: audit.by,
    });
    if (error) throw toDomainException(error, MOVEMENT_LABELS);
    return true;
  }

  private stamp(actorId: string): AuditStamp {
    return { at: this.clock.nowIso(), by: actorId };
  }
}
