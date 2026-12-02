import {
  type Account,
  AccountType,
  type CreateFinancingPrepaymentBody,
  type FinancingContract,
  type FinancingPaymentCandidate,
  type FinancingSummary,
  type SaveFinancingContractBody,
  type SaveFinancingInstallmentBody,
  TransactionType,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { AccountArchivedException } from '../../../accounts/exceptions/account-archived/account-archived.exception.js';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { addDaysTo, todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { TransactionBeforeOpeningBalanceException } from '../../../transactions/exceptions/transaction-before-opening-balance/transaction-before-opening-balance.exception.js';
import { ITransactionsService } from '../../../transactions/services/i.transactions.service.js';
import { balanceAt, PROJECTION_ROWS, sacProjection } from '../../policies/sac.js';
import { IFinancingRepository } from '../../repositories/i.financing.repository.js';
import { IFinancingService } from '../i.financing.service.js';

/** Janela, em dias, em torno do vencimento para sugerir o pagamento da parcela. */
const CANDIDATE_DAYS = 15;

@Injectable()
export class FinancingService extends IFinancingService {
  private readonly repository: IFinancingRepository;
  private readonly accountsService: IAccountsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;
  private readonly transactionsService: ITransactionsService;

  public constructor(
    repository: IFinancingRepository,
    accountsService: IAccountsService,
    idGenerator: IIdGenerator,
    clock: IClock,
    transactionsService: ITransactionsService,
  ) {
    super();
    this.repository = repository;
    this.accountsService = accountsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
    this.transactionsService = transactionsService;
  }

  public async summary(accountId: string): Promise<FinancingSummary> {
    const account = await this.financingAccount(accountId);
    const contract = await this.repository.findContract(account.id);
    if (!contract) {
      return {
        accountId: account.id,
        contract: null,
        balanceCents: 0,
        amortizedCents: 0,
        interestPaidCents: 0,
        insuranceAndFeesPaidCents: 0,
        installments: [],
        prepayments: [],
        remainingInstallments: 0,
        projection: [],
        projectedInterestCents: 0,
        projectedEndDate: null,
      };
    }
    const [installments, prepayments] = await Promise.all([
      this.repository.listInstallments(contract.id),
      this.repository.listPrepayments(contract.id, account.id),
    ]);
    const paid = installments.filter((installment) => installment.paidOn !== null);
    const projection = sacProjection(contract, installments, prepayments);
    return {
      accountId: account.id,
      contract,
      balanceCents: balanceAt(contract, installments, prepayments, '9999-12-31'),
      amortizedCents:
        paid.reduce((sum, installment) => sum + installment.amortizationCents, 0) +
        prepayments.reduce((sum, prepayment) => sum + prepayment.amountCents, 0),
      interestPaidCents: paid.reduce((sum, installment) => sum + installment.interestCents, 0),
      insuranceAndFeesPaidCents: paid.reduce(
        (sum, installment) => sum + installment.insuranceCents + installment.feesCents,
        0,
      ),
      installments,
      prepayments: prepayments.map((prepayment) => ({
        ...prepayment,
        computedBalanceCents: balanceAt(contract, installments, prepayments, prepayment.prepaidOn),
      })),
      remainingInstallments: projection.remainingInstallments,
      projection: projection.rows.slice(0, PROJECTION_ROWS),
      projectedInterestCents: projection.interestCents,
      projectedEndDate: projection.endDate,
    };
  }

  public async saveContract(
    accountId: string,
    body: SaveFinancingContractBody,
    context: RequestContext,
  ): Promise<FinancingSummary> {
    const account = await this.financingAccount(accountId, true);
    if (body.firstInstallmentNumber > body.termMonths) {
      throw new ValidationFailedException([
        'firstInstallmentNumber: a primeira parcela acompanhada passa do prazo',
      ]);
    }
    const current = await this.repository.findContract(account.id);
    if (!current) {
      await this.repository.createContract(
        this.idGenerator.generate(),
        account.id,
        body,
        context.userId,
      );
    } else {
      if (!body.updatedAt) {
        throw new ValidationFailedException(['updatedAt: informe a versão do contrato']);
      }
      const updated = await this.repository.updateContract(
        current.id,
        body,
        body.updatedAt,
        context.userId,
      );
      if (!updated) throw new ConcurrentModificationException();
    }
    return this.summary(account.id);
  }

  public async createInstallment(
    accountId: string,
    body: SaveFinancingInstallmentBody,
    context: RequestContext,
  ): Promise<FinancingSummary> {
    const { account, contract } = await this.contractOf(accountId);
    await this.assertInstallment(contract, body);
    await this.repository.createInstallment(
      this.idGenerator.generate(),
      contract.id,
      body,
      context.userId,
    );
    return this.summary(account.id);
  }

  public async updateInstallment(
    accountId: string,
    installmentId: string,
    body: SaveFinancingInstallmentBody,
    context: RequestContext,
  ): Promise<FinancingSummary> {
    const { account, contract } = await this.contractOf(accountId);
    await this.assertInstallment(contract, body);
    if (
      !(await this.repository.updateInstallment(installmentId, contract.id, body, context.userId))
    ) {
      throw new EntityNotFoundException('a parcela');
    }
    return this.summary(account.id);
  }

  public async deleteInstallment(
    accountId: string,
    installmentId: string,
  ): Promise<FinancingSummary> {
    const { account, contract } = await this.contractOf(accountId);
    if (!(await this.repository.deleteInstallment(installmentId, contract.id))) {
      throw new EntityNotFoundException('a parcela');
    }
    return this.summary(account.id);
  }

  public async createPrepayment(
    accountId: string,
    body: CreateFinancingPrepaymentBody,
    context: RequestContext,
  ): Promise<FinancingSummary> {
    const { account, contract } = await this.contractOf(accountId);
    const counterpart = await this.accountsService.getById(body.counterpartAccountId);
    if (counterpart.type !== AccountType.CHECKING) {
      throw new ValidationFailedException([
        'counterpartAccountId: a amortização extra sai de uma conta corrente',
      ]);
    }
    if (!counterpart.isActive()) throw new AccountArchivedException();
    for (const side of [account, counterpart]) {
      if (body.prepaidOn < side.openingBalanceDate) {
        throw new TransactionBeforeOpeningBalanceException();
      }
    }
    await this.repository.createPrepayment(
      {
        id: this.idGenerator.generate(),
        contractId: contract.id,
        prepaidOn: body.prepaidOn,
        amountCents: body.amountCents,
        mode: body.mode,
        reportedBalanceCents: body.reportedBalanceCents,
        transferId: this.idGenerator.generate(),
        outgoingId: this.idGenerator.generate(),
        incomingId: this.idGenerator.generate(),
        fromAccountId: counterpart.id,
        toAccountId: account.id,
        description: `Amortização extra · ${account.nickname}`,
      },
      context.userId,
    );
    return this.summary(account.id);
  }

  public async archivePrepayment(
    accountId: string,
    prepaymentId: string,
    context: RequestContext,
  ): Promise<FinancingSummary> {
    const { account, contract } = await this.contractOf(accountId);
    if (!(await this.repository.archivePrepayment(prepaymentId, contract.id, context.userId))) {
      throw new EntityNotFoundException('a amortização extra');
    }
    return this.summary(account.id);
  }

  public async paymentCandidates(
    accountId: string,
    dueDate: string,
    totalCents: number,
    context: RequestContext,
  ): Promise<FinancingPaymentCandidate[]> {
    await this.contractOf(accountId);
    const candidates = await this.repository.paymentCandidates(
      totalCents,
      addDaysTo(dueDate, -CANDIDATE_DAYS),
      addDaysTo(dueDate, CANDIDATE_DAYS),
    );
    const visible = await Promise.all(
      candidates.map((candidate) => this.isFullyVisible(candidate, context)),
    );
    return candidates.filter((_, index) => visible[index]);
  }

  /**
   * A busca é por valor exato, então só entra a despesa que quem vê enxerga inteira: a regra da
   * privacidade da mesada (P2) é a de `getVisible`; se ela esconder algum item, o valor visível
   * difere do total e a despesa fica de fora (senão o total revelaria a parte privada).
   */
  private async isFullyVisible(
    candidate: FinancingPaymentCandidate,
    context: RequestContext,
  ): Promise<boolean> {
    try {
      const transaction = await this.transactionsService.getVisible(
        candidate.transactionId,
        context,
      );
      return Math.abs(transaction.amountCents) === candidate.amountCents;
    } catch (error) {
      if (error instanceof EntityNotFoundException) return false;
      throw error;
    }
  }

  private async financingAccount(accountId: string, forWrite = false): Promise<Account> {
    const account = await this.accountsService.getById(accountId);
    if (account.type !== AccountType.FINANCING) {
      throw new ValidationFailedException(['accountId: a conta não é de financiamento']);
    }
    if (forWrite && !account.isActive()) throw new AccountArchivedException();
    return account;
  }

  private async contractOf(
    accountId: string,
  ): Promise<{ account: Account; contract: FinancingContract }> {
    const account = await this.financingAccount(accountId, true);
    const contract = await this.repository.findContract(account.id);
    if (!contract) {
      throw new ValidationFailedException(['accountId: cadastre o contrato antes']);
    }
    return { account, contract };
  }

  /** Regras da parcela (UC-56): número no prazo, partes = total, pagamento numa despesa ativa. */
  private async assertInstallment(
    contract: FinancingContract,
    body: SaveFinancingInstallmentBody,
  ): Promise<void> {
    const problems = [
      ...(body.number < contract.firstInstallmentNumber || body.number > contract.termMonths
        ? [`number: a parcela vai de ${contract.firstInstallmentNumber} a ${contract.termMonths}`]
        : []),
      ...(body.amortizationCents + body.interestCents + body.insuranceCents + body.feesCents !==
      body.totalCents
        ? ['totalCents: amortização + juros + seguros + taxas tem que dar o total']
        : []),
      ...(body.transactionId && !body.paidOn
        ? ['paidOn: informe a data do pagamento ao ligar a despesa']
        : []),
      ...(body.paidOn && body.paidOn > todayInSaoPaulo(this.clock.now())
        ? ['paidOn: o pagamento não pode ser de um dia futuro']
        : []),
    ];
    if (problems.length > 0) throw new ValidationFailedException(problems);
    if (body.transactionId) {
      const transaction = await this.repository.findTransaction(body.transactionId);
      if (!transaction || transaction.archived || transaction.type !== TransactionType.EXPENSE) {
        throw new ValidationFailedException([
          'transactionId: o pagamento precisa ser uma despesa ativa',
        ]);
      }
    }
  }
}
