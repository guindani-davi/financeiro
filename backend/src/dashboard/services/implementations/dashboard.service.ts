import { CategoryKind, type MonthDashboard } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { AllowancePrivacyPolicy } from '../../../transactions/policies/allowance-privacy.policy.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { IDashboardRepository } from '../../repositories/i.dashboard.repository.js';
import { IDashboardService } from '../i.dashboard.service.js';

@Injectable()
export class DashboardService extends IDashboardService {
  private readonly repository: IDashboardRepository;
  private readonly accountsService: IAccountsService;
  private readonly usersService: IUsersService;
  private readonly privacy: AllowancePrivacyPolicy;

  public constructor(
    repository: IDashboardRepository,
    accountsService: IAccountsService,
    usersService: IUsersService,
    privacy: AllowancePrivacyPolicy,
  ) {
    super();
    this.repository = repository;
    this.accountsService = accountsService;
    this.usersService = usersService;
    this.privacy = privacy;
  }

  public async getMonth(referenceMonth: string, context: RequestContext): Promise<MonthDashboard> {
    const [rows, accounts, users] = await Promise.all([
      this.repository.monthTotals(referenceMonth),
      this.accountsService.list(),
      this.usersService.listActiveSafe(),
    ]);
    const nameOf = (userId: string | null) =>
      userId === null ? 'Casal' : (users.find((user) => user.id === userId)?.name ?? 'Outro');

    const expenses = rows.filter((row) => row.kind === CategoryKind.EXPENSE);
    const incomes = rows.filter((row) => row.kind === CategoryKind.INCOME);
    const sum = (list: typeof rows) => list.reduce((total, row) => total + row.totalCents, 0);
    const expenseCents = sum(expenses);
    const incomeCents = sum(incomes);

    return {
      referenceMonth,
      incomeCents,
      expenseCents,
      balanceCents: incomeCents - expenseCents,
      expenseCategories: this.privacy.groupMonthTotals(
        expenses,
        context.userId,
        (ownerId) => `Mesada — ${nameOf(ownerId)}`,
      ),
      incomeCategories: this.privacy.groupMonthTotals(
        incomes,
        context.userId,
        (ownerId) => `Privado — ${nameOf(ownerId)}`,
      ),
      accounts: accounts
        .filter((account) => account.isActive())
        .map((account) => ({
          accountId: account.id,
          nickname: account.nickname,
          ownerId: account.ownerId,
          ownerName: nameOf(account.ownerId),
          balanceCents: account.balanceCents,
        })),
    };
  }
}
