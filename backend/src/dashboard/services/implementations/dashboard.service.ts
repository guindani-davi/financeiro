import {
  AccountType,
  CardBillStatus,
  cardBillMonth,
  CategoryKind,
  type DashboardCard,
  type CategoryTotal,
  type MonthDashboard,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IBudgetService } from '../../../budget/services/i.budget.service.js';
import { ICardsService } from '../../../cards/services/i.cards.service.js';
import { IClock } from '../../../clock/i.clock.js';
import { todayInSaoPaulo } from '../../../commitments/policies/months.js';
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
  private readonly cardsService: ICardsService;
  private readonly clock: IClock;

  public constructor(
    repository: IDashboardRepository,
    accountsService: IAccountsService,
    usersService: IUsersService,
    privacy: AllowancePrivacyPolicy,
    budgetService: IBudgetService,
    receivablesService: IReceivablesService,
    reservesService: IReservesService,
    cardsService: ICardsService,
    clock: IClock,
  ) {
    super();
    this.clock = clock;
    this.cardsService = cardsService;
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
    const cards = await this.cards(
      accounts.filter((account) => account.isActive() && account.type === AccountType.CREDIT_CARD),
      context,
    );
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
      cards,
      accounts: accounts
        .filter((account) => account.isActive())
        .map((account) => ({
          accountId: account.id,
          nickname: account.nickname,
          ownerId: account.ownerId,
          ownerName: nameOf(account.ownerId),
          type: account.type,
          balanceCents: account.balanceCents,
        })),
    };
  }

  /** O que se deve em cada cartão: as fechadas em aberto e a fatura atual (UC-60, UC-18). */
  private async cards(
    cards: readonly { id: string; nickname: string }[],
    context: RequestContext,
  ): Promise<DashboardCard[]> {
    const today = todayInSaoPaulo(this.clock.now());
    return Promise.all(
      cards.map(async (card) => {
        const summary = await this.cardsService.summary(card.id, context);
        // A fatura do ciclo de hoje (as futuras, de parcelas, ficam na tela do cartão).
        const cycle =
          summary.closingDay !== null && summary.dueDay !== null
            ? cardBillMonth(today, summary.closingDay, summary.dueDay)
            : null;
        const current = summary.bills.find(
          (bill) => bill.referenceMonth === cycle && bill.status === CardBillStatus.OPEN,
        );
        return {
          accountId: card.id,
          nickname: card.nickname,
          hasDays: summary.closingDay !== null,
          closedOpenCents: summary.closedOpenCents,
          openBill: current
            ? {
                referenceMonth: current.referenceMonth,
                closingDate: current.closingDate,
                dueDate: current.dueDate,
                totalCents: current.totalCents,
              }
            : null,
        };
      }),
    );
  }
}
