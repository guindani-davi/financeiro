import {
  AccountType,
  CategoryKind,
  type CategoryTotal,
  type MonthDashboard,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IBudgetService } from '../../../budget/services/i.budget.service.js';
import { IReceivablesService } from '../../../receivables/services/i.receivables.service.js';
import { IReservesService } from '../../../reserves/services/i.reserves.service.js';
import { AllowancePrivacyPolicy } from '../../../transactions/policies/allowance-privacy.policy.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { IDashboardRepository } from '../../repositories/i.dashboard.repository.js';
import { IDashboardService } from '../i.dashboard.service.js';

/** Contas que entram no patrimônio (G35). */
const NET_WORTH_TYPES: ReadonlySet<AccountType> = new Set([
  AccountType.CHECKING,
  AccountType.BENEFIT,
  AccountType.INVESTMENT,
  AccountType.CREDIT_CARD,
  // Com contrato, o saldo é −o saldo devedor (G33).
  AccountType.FINANCING,
]);

@Injectable()
export class DashboardService extends IDashboardService {
  private readonly repository: IDashboardRepository;
  private readonly accountsService: IAccountsService;
  private readonly usersService: IUsersService;
  private readonly privacy: AllowancePrivacyPolicy;
  private readonly budgetService: IBudgetService;
  private readonly receivablesService: IReceivablesService;
  private readonly reservesService: IReservesService;

  public constructor(
    repository: IDashboardRepository,
    accountsService: IAccountsService,
    usersService: IUsersService,
    privacy: AllowancePrivacyPolicy,
    budgetService: IBudgetService,
    receivablesService: IReceivablesService,
    reservesService: IReservesService,
  ) {
    super();
    this.reservesService = reservesService;
    this.receivablesService = receivablesService;
    this.repository = repository;
    this.accountsService = accountsService;
    this.usersService = usersService;
    this.privacy = privacy;
    this.budgetService = budgetService;
  }

  public async getMonth(referenceMonth: string, context: RequestContext): Promise<MonthDashboard> {
    const [rows, accounts, users, planning, receivables, reserves] = await Promise.all([
      this.repository.monthTotals(referenceMonth),
      this.accountsService.list(),
      this.usersService.listActiveSafe(),
      this.budgetService.summary(referenceMonth, context),
      this.receivablesService.summary(),
      this.reservesService.progress(),
    ]);
    const nameOf = (userId: string | null) =>
      userId === null ? 'Casal' : (users.find((user) => user.id === userId)?.name ?? 'Outro');

    const expenseCategories = this.privacy.groupMonthTotals(
      rows.filter((row) => row.kind === CategoryKind.EXPENSE),
      context.userId,
      (ownerId) => `Mesada — ${nameOf(ownerId)}`,
    );
    const incomeCategories = this.privacy.groupMonthTotals(
      rows.filter((row) => row.kind === CategoryKind.INCOME),
      context.userId,
      (ownerId) => `Privado — ${nameOf(ownerId)}`,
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
      budget: planning.budget,
      upcomingBills: planning.upcomingBills,
      receivableOpenCents: receivables.totalOpenCents,
      benefitIncomeCents: rows
        .filter((row) => row.kind === CategoryKind.INCOME)
        .reduce((sum, row) => sum + row.benefitCents, 0),
      // G35: o saldo do cartão já é −(o que se deve, inclusive parcelas futuras) e o do
      // financiamento, −o saldo devedor.
      netWorthCents: accounts
        .filter((account) => account.isActive() && NET_WORTH_TYPES.has(account.type))
        .reduce((sum, account) => sum + account.balanceCents, 0),
      reserves,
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
