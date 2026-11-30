import {
  type AllocationCandidate,
  type AllowanceAllocation,
  type CreateAllowanceAllocationBody,
  ReferenceMonth,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { addDaysTo, todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IReservesService } from '../../../reserves/services/i.reserves.service.js';
import { AllowanceAllocationInvalidException } from '../../exceptions/allowance-allocation-invalid/allowance-allocation-invalid.exception.js';
import { IAllocationsRepository } from '../../repositories/i.allocations.repository.js';
import { IAllocationsService } from '../i.allocations.service.js';
import { IBudgetService } from '../i.budget.service.js';

/** Aportes destináveis: dos últimos 60 dias (UC-37). */
const CANDIDATE_DAYS = 60;

@Injectable()
export class AllocationsService extends IAllocationsService {
  private readonly repository: IAllocationsRepository;
  private readonly budgetService: IBudgetService;
  private readonly reservesService: IReservesService;
  private readonly accountsService: IAccountsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IAllocationsRepository,
    budgetService: IBudgetService,
    reservesService: IReservesService,
    accountsService: IAccountsService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.budgetService = budgetService;
    this.reservesService = reservesService;
    this.accountsService = accountsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async candidates(): Promise<AllocationCandidate[]> {
    const today = todayInSaoPaulo(this.clock.now());
    const [deposits, allocations, accounts, names] = await Promise.all([
      this.repository.recentDeposits(addDaysTo(today, -CANDIDATE_DAYS)),
      this.repository.listActive(),
      this.accountsService.list(),
      this.reservesService.names(),
    ]);
    const linksByDate = new Map<string, Map<string, string[]>>();
    const candidates: AllocationCandidate[] = [];
    for (const deposit of deposits) {
      if (!linksByDate.has(deposit.movementDate)) {
        linksByDate.set(
          deposit.movementDate,
          await this.reservesService.reservesOfAccountsAt(deposit.movementDate),
        );
      }
      const reserveIds = linksByDate.get(deposit.movementDate)!.get(deposit.accountId) ?? [];
      const allocated = allocations
        .filter((allocation) => allocation.investmentMovementId === deposit.id)
        .reduce((sum, allocation) => sum + allocation.amountCents, 0);
      const availableCents = deposit.grossCents - allocated;
      if (reserveIds.length === 0 || availableCents <= 0) continue;
      candidates.push({
        investmentMovementId: deposit.id,
        accountId: deposit.accountId,
        accountName: accounts.find((account) => account.id === deposit.accountId)?.nickname ?? '',
        movementDate: deposit.movementDate,
        grossCents: deposit.grossCents,
        availableCents,
        reserves: reserveIds.map((id) => ({ id, name: names.get(id) ?? 'Reserva' })),
      });
    }
    return candidates;
  }

  public async create(
    body: CreateAllowanceAllocationBody,
    context: RequestContext,
  ): Promise<AllowanceAllocation> {
    const candidate = (await this.candidates()).find(
      (item) => item.investmentMovementId === body.investmentMovementId,
    );
    if (!candidate || !candidate.reserves.some((reserve) => reserve.id === body.reserveId)) {
      throw new AllowanceAllocationInvalidException();
    }
    if (body.amountCents > candidate.availableCents) {
      throw new ValidationFailedException([
        'amountCents: passa do que resta do aporte para destinar',
      ]);
    }
    const today = todayInSaoPaulo(this.clock.now());
    const summary = await this.budgetService.allowanceSummary(
      ReferenceMonth.fromIsoDate(today).toIsoDate(),
      context,
    );
    const accumulated =
      summary.people.find((person) => person.userId === context.userId)?.accumulatedCents ?? 0;
    if (body.amountCents > accumulated) {
      throw new ValidationFailedException(['amountCents: passa do acumulado da sua mesada']);
    }

    const id = this.idGenerator.generate();
    await this.repository.create(
      {
        id,
        userId: context.userId,
        reserveId: body.reserveId,
        investmentMovementId: body.investmentMovementId,
        amountCents: body.amountCents,
        allocatedOn: today,
      },
      context.userId,
    );
    return {
      id,
      reserveId: body.reserveId,
      reserveName: candidate.reserves.find((reserve) => reserve.id === body.reserveId)!.name,
      investmentMovementId: body.investmentMovementId,
      amountCents: body.amountCents,
      allocatedOn: today,
    };
  }

  public async archive(id: string, context: RequestContext): Promise<void> {
    if (!(await this.repository.archive(id, context.userId, context.userId))) {
      throw new EntityNotFoundException('a destinação');
    }
  }
}
