import {
  AccountType,
  addMonthsToDate,
  CardBillStatus,
  cardBillDates,
  type CardSummary,
  ReferenceMonth,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { addDaysTo, todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { cardBills, installmentPlans } from '../../policies/card-bills.js';
import { ICardsRepository } from '../../repositories/i.cards.repository.js';
import { type CardBillDue, ICardsService } from '../i.cards.service.js';

/** Faturas mostradas: um ano e meio de histórico basta para conferir. */
const BILLS_LIMIT = 18;

@Injectable()
export class CardsService extends ICardsService {
  private readonly repository: ICardsRepository;
  private readonly accountsService: IAccountsService;
  private readonly clock: IClock;

  public constructor(
    repository: ICardsRepository,
    accountsService: IAccountsService,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.accountsService = accountsService;
    this.clock = clock;
  }

  public async summary(accountId: string, context: RequestContext): Promise<CardSummary> {
    const account = await this.accountsService.getById(accountId);
    if (account.type !== AccountType.CREDIT_CARD) {
      throw new ValidationFailedException(['accountId: a conta não é um cartão de crédito']);
    }
    const today = todayInSaoPaulo(this.clock.now());
    const [months, installments] = await Promise.all([
      this.repository.months(account.id),
      this.repository.listInstallments(account.id),
    ]);
    const bills =
      account.closingDay !== null && account.dueDay !== null
        ? cardBills(months, account.closingDay, account.dueDay, today)
        : [];
    const plans = installmentPlans(installments, ReferenceMonth.fromIsoDate(today).toIsoDate());
    // As descrições das compras podem ser da mesada: só o dono (ou o casal, no cartão do casal).
    const canSeePurchases = account.ownerId === null || account.ownerId === context.userId;
    return {
      accountId: account.id,
      closingDay: account.closingDay,
      dueDay: account.dueDay,
      bills: bills.slice(0, BILLS_LIMIT),
      closedOpenCents: bills
        .filter((bill) => bill.status !== CardBillStatus.OPEN)
        .reduce((sum, bill) => sum + Math.max(0, bill.totalCents - bill.paidCents), 0),
      installments: canSeePurchases ? plans : [],
      committedFutureCents: plans.reduce((sum, plan) => sum + plan.remainingCents, 0),
    };
  }

  public async openBillsDue(fromDate: string, toDate: string): Promise<CardBillDue[]> {
    const today = todayInSaoPaulo(this.clock.now());
    const cards = (await this.accountsService.list()).filter(
      (account) =>
        account.type === AccountType.CREDIT_CARD &&
        account.isActive() &&
        account.closingDay !== null &&
        account.dueDay !== null,
    );
    const due: CardBillDue[] = [];
    for (const card of cards) {
      const bills = cardBills(
        await this.repository.months(card.id),
        card.closingDay!,
        card.dueDay!,
        today,
      );
      for (const bill of bills) {
        if (
          bill.status !== CardBillStatus.OPEN &&
          bill.status !== CardBillStatus.PAID &&
          bill.dueDate >= fromDate &&
          bill.dueDate <= toDate
        ) {
          due.push({
            ...bill,
            accountId: card.id,
            accountName: card.nickname,
            ownerId: card.ownerId,
            periodStart: cardBillDates(
              addMonthsToDate(bill.referenceMonth, -1),
              card.closingDay!,
              card.dueDay!,
            ).closingDate,
            periodEnd: addDaysTo(bill.closingDate, -1),
          });
        }
      }
    }
    return due;
  }
}
