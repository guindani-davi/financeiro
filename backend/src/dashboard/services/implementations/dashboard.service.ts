import { CategoryKind, type CategoryTotal, type MonthDashboard } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IBudgetService } from '../../../budget/services/i.budget.service.js';
import { IReceivablesService } from '../../../receivables/services/i.receivables.service.js';
import { AllowancePrivacyPolicy } from '../../../transactions/policies/allowance-privacy.policy.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import {
  IDashboardRepository,
  type UnclassifiedTotalRow,
} from '../../repositories/i.dashboard.repository.js';
import { IDashboardService } from '../i.dashboard.service.js';

/**
 * Junta as linhas "A classificar" (importadas ainda sem itens, 16.4) e reordena do maior para o
 * menor. A do outro dono vem só com o total, como a mesada.
 */
function withUnclassified(
  categories: CategoryTotal[],
  unclassified: readonly UnclassifiedTotalRow[],
  label: (ownerId: string | null) => string,
): CategoryTotal[] {
  const extra = unclassified.map((row) => ({
    categoryId: null,
    name: label(row.ownerId),
    totalCents: row.totalCents,
    benefitCents: 0,
    subcategories: [],
    isPrivateSummary: false,
    isUnclassified: true,
  }));
  return [...categories, ...extra].sort((a, b) => b.totalCents - a.totalCents);
}

@Injectable()
export class DashboardService extends IDashboardService {
  private readonly repository: IDashboardRepository;
  private readonly accountsService: IAccountsService;
  private readonly usersService: IUsersService;
  private readonly privacy: AllowancePrivacyPolicy;
  private readonly budgetService: IBudgetService;
  private readonly receivablesService: IReceivablesService;

  public constructor(
    repository: IDashboardRepository,
    accountsService: IAccountsService,
    usersService: IUsersService,
    privacy: AllowancePrivacyPolicy,
    budgetService: IBudgetService,
    receivablesService: IReceivablesService,
  ) {
    super();
    this.receivablesService = receivablesService;
    this.repository = repository;
    this.accountsService = accountsService;
    this.usersService = usersService;
    this.privacy = privacy;
    this.budgetService = budgetService;
  }

  public async getMonth(referenceMonth: string, context: RequestContext): Promise<MonthDashboard> {
    const [rows, unclassified, reviewPendingCount, accounts, users, planning, receivables] =
      await Promise.all([
        this.repository.monthTotals(referenceMonth),
        this.repository.unclassifiedTotals(referenceMonth),
        this.repository.reviewPendingCount(context.userId),
        this.accountsService.list(),
        this.usersService.listActiveSafe(),
        this.budgetService.summary(referenceMonth, context),
        this.receivablesService.summary(),
      ]);
    const nameOf = (userId: string | null) =>
      userId === null ? 'Casal' : (users.find((user) => user.id === userId)?.name ?? 'Outro');

    const unclassifiedLabel = (ownerId: string | null) =>
      ownerId === context.userId ? 'A classificar' : `A classificar — ${nameOf(ownerId)}`;
    const expenseCategories = withUnclassified(
      this.privacy.groupMonthTotals(
        rows.filter((row) => row.kind === CategoryKind.EXPENSE),
        context.userId,
        (ownerId) => `Mesada — ${nameOf(ownerId)}`,
      ),
      unclassified.filter((row) => row.kind === CategoryKind.EXPENSE),
      unclassifiedLabel,
    );
    const incomeCategories = withUnclassified(
      this.privacy.groupMonthTotals(
        rows.filter((row) => row.kind === CategoryKind.INCOME),
        context.userId,
        (ownerId) => `Privado — ${nameOf(ownerId)}`,
      ),
      unclassified.filter((row) => row.kind === CategoryKind.INCOME),
      unclassifiedLabel,
    );
    const sum = (list: readonly CategoryTotal[]) =>
      list.reduce((total, category) => total + category.totalCents, 0);
    const expenseCents = sum(expenseCategories);
    const incomeCents = sum(incomeCategories);

    return {
      referenceMonth,
      incomeCents,
      expenseCents,
      balanceCents: incomeCents - expenseCents,
      expenseCategories,
      incomeCategories,
      reviewPendingCount,
      budget: planning.budget,
      upcomingBills: planning.upcomingBills,
      receivableOpenCents: receivables.totalOpenCents,
      benefitIncomeCents: rows
        .filter((row) => row.kind === CategoryKind.INCOME)
        .reduce((sum, row) => sum + row.benefitCents, 0),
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
