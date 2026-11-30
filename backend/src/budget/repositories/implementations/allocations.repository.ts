import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { AllowanceAllocationInvalidException } from '../../exceptions/allowance-allocation-invalid/allowance-allocation-invalid.exception.js';
import {
  IAllocationsRepository,
  type NewAllocation,
  type RecentDeposit,
  type StoredAllocation,
} from '../i.allocations.repository.js';

const LABELS: EntityLabels = { definite: 'a destinação', indefinite: 'uma destinação' };

const FUNCTION_ERRORS = {
  ALLOWANCE_ALLOCATION_INVALID: () => new AllowanceAllocationInvalidException(),
};

@Injectable()
export class AllocationsRepository extends IAllocationsRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;

  public constructor(database: IDatabaseClient, clock: IClock) {
    super();
    this.database = database;
    this.clock = clock;
  }

  public async listActive(): Promise<StoredAllocation[]> {
    const { data, error } = await this.database.client
      .from('allowance_allocations')
      .select('*, reserves(name)')
      .is('archived_at', null);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      id: row.id,
      userId: row.user_id,
      reserveId: row.reserve_id,
      reserveName: row.reserves?.name ?? 'Reserva',
      investmentMovementId: row.investment_movement_id,
      amountCents: row.amount_cents,
      allocatedOn: row.allocated_on,
    }));
  }

  public async recentDeposits(fromDate: string): Promise<RecentDeposit[]> {
    const { data, error } = await this.database.client
      .from('investment_movements')
      .select('id, account_id, movement_date, gross_cents')
      .eq('kind', 'deposit')
      .is('archived_at', null)
      .gte('movement_date', fromDate)
      .order('movement_date', { ascending: false });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      id: row.id,
      accountId: row.account_id,
      movementDate: row.movement_date,
      grossCents: row.gross_cents,
    }));
  }

  public async create(allocation: NewAllocation, actorId: string): Promise<void> {
    const at = this.clock.nowIso();
    const { error } = await this.database.client.from('allowance_allocations').insert({
      id: allocation.id,
      user_id: allocation.userId,
      reserve_id: allocation.reserveId,
      investment_movement_id: allocation.investmentMovementId,
      amount_cents: allocation.amountCents,
      allocated_on: allocation.allocatedOn,
      created_at: at,
      created_by: actorId,
      updated_at: at,
      updated_by: actorId,
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
  }

  public async archive(id: string, userId: string, actorId: string): Promise<boolean> {
    const at = this.clock.nowIso();
    const { data, error } = await this.database.client
      .from('allowance_allocations')
      .update({ archived_at: at, updated_at: at, updated_by: actorId })
      .eq('id', id)
      .eq('user_id', userId)
      .is('archived_at', null)
      .select('id');
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
    return data.length === 1;
  }
}
