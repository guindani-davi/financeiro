import { BudgetScope } from '@financeiro/shared';
import type {
  AllowanceSummary,
  AllowanceVersion,
  BudgetLine,
  SaveAllowanceBody,
  BudgetMonth,
  SaveBudgetLineBody,
  SaveBudgetOverrideBody,
  SetBudgetModeBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { ICategoriesService } from '../../../categories/services/i.categories.service.js';
import { IClock } from '../../../clock/i.clock.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { addDaysTo, todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { allowanceSummary, monthlyAllowance } from '../../policies/allowances.js';
import { IAllocationsRepository } from '../../repositories/i.allocations.repository.js';
import { budgetMonth } from '../../policies/budget-month.js';
import { IBudgetRepository } from '../../repositories/i.budget.repository.js';
import { IBudgetService, type PlanningSummary } from '../i.budget.service.js';

/** "Contas a vencer" do Início: até 7 dias à frente. */
const UPCOMING_DAYS = 7;

@Injectable()
export class BudgetService extends IBudgetService {
  private readonly repository: IBudgetRepository;
  private readonly categoriesService: ICategoriesService;
  private readonly usersService: IUsersService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;
  private readonly allocations: IAllocationsRepository;

  public constructor(
    repository: IBudgetRepository,
    categoriesService: ICategoriesService,
    usersService: IUsersService,
    idGenerator: IIdGenerator,
    clock: IClock,
    allocations: IAllocationsRepository,
  ) {
    super();
    this.allocations = allocations;
    this.repository = repository;
    this.categoriesService = categoriesService;
    this.usersService = usersService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async getMonth(
    referenceMonth: string,
    context: RequestContext,
    scope: BudgetScope = BudgetScope.TOTAL,
  ): Promise<BudgetMonth> {
    const [mode, lines, overrides, totals, occurrences, categories, users, versions] =
      await Promise.all([
        this.repository.mode(referenceMonth),
        this.repository.lines(),
        this.repository.overrides(referenceMonth),
        this.repository.monthTotals(referenceMonth),
        this.repository.occurrences(referenceMonth, this.audit(context)),
        this.categoriesService.listTree(),
        this.usersService.listActiveSafe(),
        this.repository.allowances(),
      ]);
    const nameOf = (userId: string) => users.find((user) => user.id === userId)?.name ?? 'Outro';
    return budgetMonth({
      referenceMonth,
      mode,
      scope,
      viewerId: context.userId,
      categories,
      lines,
      overrides,
      totals,
      occurrences,
      privateLabel: (ownerId) => `Mesada — ${nameOf(ownerId)}`,
      allowanceBudget: {
        amountCents: users.reduce(
          (sum, user) => sum + monthlyAllowance(versions, user.id, referenceMonth, false),
          0,
        ),
        emergencyAmountCents: users.reduce(
          (sum, user) => sum + monthlyAllowance(versions, user.id, referenceMonth, true),
          0,
        ),
      },
    });
  }

  public allowances(): Promise<AllowanceVersion[]> {
    return this.repository.allowances();
  }

  public async saveAllowance(body: SaveAllowanceBody, context: RequestContext): Promise<void> {
    if (!(await this.usersService.findActiveById(body.userId))) {
      throw new EntityNotFoundException('a pessoa');
    }
    await this.repository.saveAllowance(
      this.idGenerator.generate(),
      {
        userId: body.userId,
        kind: body.kind,
        validFrom: body.validFrom,
        amountCents: body.amountCents,
      },
      this.audit(context),
    );
  }

  public async allowanceSummary(
    referenceMonth: string,
    context: RequestContext,
  ): Promise<AllowanceSummary> {
    const [versions, users] = await Promise.all([
      this.repository.allowances(),
      this.usersService.listActiveSafe(),
    ]);
    const first = versions.map((version) => version.validFrom).sort()[0] ?? referenceMonth;
    const from = first < referenceMonth ? first : referenceMonth;
    const [spending, emergencyMonths, allocations] = await Promise.all([
      this.repository.allowanceSpending(from, referenceMonth),
      this.repository.emergencyMonths(from, referenceMonth),
      this.allocations.listActive(),
    ]);
    return allowanceSummary({
      referenceMonth,
      viewerId: context.userId,
      people: users.map((user) => ({ id: user.id, name: user.name })),
      versions,
      spending,
      emergencyMonths,
      allocations,
    });
  }

  public lines(): Promise<BudgetLine[]> {
    return this.repository.lines();
  }

  public async saveLine(body: SaveBudgetLineBody, context: RequestContext): Promise<void> {
    if ((body.amountCents === null) !== (body.emergencyAmountCents === null)) {
      throw new ValidationFailedException([
        'emergencyAmountCents: informe os dois valores, ou nenhum para encerrar a linha',
      ]);
    }
    await this.repository.saveLine(
      this.idGenerator.generate(),
      {
        categoryId: body.categoryId,
        validFrom: body.validFrom,
        amountCents: body.amountCents,
        emergencyAmountCents: body.emergencyAmountCents,
      },
      this.audit(context),
    );
  }

  public saveOverride(
    referenceMonth: string,
    categoryId: string,
    body: SaveBudgetOverrideBody,
    context: RequestContext,
  ): Promise<void> {
    return this.repository.saveOverride(
      this.idGenerator.generate(),
      referenceMonth,
      {
        categoryId,
        amountCents: body.amountCents,
        emergencyAmountCents: body.emergencyAmountCents,
      },
      this.audit(context),
    );
  }

  public deleteOverride(referenceMonth: string, categoryId: string): Promise<void> {
    return this.repository.deleteOverride(referenceMonth, categoryId);
  }

  public setMode(
    referenceMonth: string,
    body: SetBudgetModeBody,
    context: RequestContext,
  ): Promise<void> {
    return this.repository.setMode(
      this.idGenerator.generate(),
      referenceMonth,
      body.mode,
      this.audit(context),
    );
  }

  public async summary(referenceMonth: string, context: RequestContext): Promise<PlanningSummary> {
    const today = todayInSaoPaulo(this.clock.now());
    const [month, upcomingBills] = await Promise.all([
      this.getMonth(referenceMonth, context),
      this.repository.openBillsDueBy(addDaysTo(today, UPCOMING_DAYS), today),
    ]);
    return { budget: month.totals, upcomingBills };
  }

  private audit(context: RequestContext) {
    return { at: this.clock.nowIso(), by: context.userId };
  }
}
