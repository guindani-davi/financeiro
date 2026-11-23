import { AccountType, type CardSummary } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { billStatus, installmentPlans } from '../../policies/installment-plans.js';
import { ICardsRepository } from '../../repositories/i.cards.repository.js';
import { ICardsService } from '../i.cards.service.js';

/** Faturas mostradas: um ano e meio de histórico basta para conferir. */
const BILLS_LIMIT = 18;

@Injectable()
export class CardsService extends ICardsService {
  private readonly repository: ICardsRepository;
  private readonly accountsService: IAccountsService;

  public constructor(repository: ICardsRepository, accountsService: IAccountsService) {
    super();
    this.repository = repository;
    this.accountsService = accountsService;
  }

  public async summary(accountId: string, context: RequestContext): Promise<CardSummary> {
    const account = await this.accountsService.getById(accountId);
    if (account.type !== AccountType.CREDIT_CARD) {
      throw new ValidationFailedException(['accountId: a conta não é um cartão de crédito']);
    }
    const [bills, installments] = await Promise.all([
      this.repository.listBills(account.id, BILLS_LIMIT),
      this.repository.listInstallments(account.id),
    ]);
    const plans = installmentPlans(installments);
    // As descrições das compras podem ser da mesada: só o dono (ou o casal, no cartão do casal).
    const canSeePurchases = account.ownerId === null || account.ownerId === context.userId;
    return {
      accountId: account.id,
      bills: bills.map((bill) => ({
        ...bill,
        status: billStatus(bill.totalCents, bill.paidCents),
      })),
      installments: canSeePurchases ? plans : [],
      committedFutureCents: plans.reduce((sum, plan) => sum + plan.remainingCents, 0),
    };
  }
}
