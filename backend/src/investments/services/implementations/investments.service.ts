import {
  type Account,
  AccountType,
  type CreateInvestmentMovementBody,
  type InvestmentAccountDetail,
  type InvestmentBalance,
  type InvestmentMonth,
  type InvestmentMovement,
  InvestmentMovementKind,
  type InvestmentSnapshot,
  type InvestmentsOverview,
  ReferenceMonth,
  type SaveInvestmentSnapshotBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { AccountArchivedException } from '../../../accounts/exceptions/account-archived/account-archived.exception.js';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { TransactionBeforeOpeningBalanceException } from '../../../transactions/exceptions/transaction-before-opening-balance/transaction-before-opening-balance.exception.js';
import type { InvestmentMovementData } from '../../mappers/investment.mapper.js';
import { withYield } from '../../policies/investment-yield.js';
import { IInvestmentsRepository } from '../../repositories/i.investments.repository.js';
import { IInvestmentsService } from '../i.investments.service.js';

/** Meses mostrados: o atual e os 11 anteriores. */
const MONTHS = 12;

@Injectable()
export class InvestmentsService extends IInvestmentsService {
  private readonly repository: IInvestmentsRepository;
  private readonly accountsService: IAccountsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IInvestmentsRepository,
    accountsService: IAccountsService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.accountsService = accountsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async overview(): Promise<InvestmentsOverview> {
    const accounts = (await this.accountsService.list()).filter(
      (account) => account.type === AccountType.INVESTMENT && account.isActive(),
    );
    const [balances, months] = await Promise.all([
      this.balances(accounts.map((account) => account.id)),
      this.months(),
    ]);
    return { balances, months };
  }

  public async missingSnapshots(
    month: string,
  ): Promise<{ accountId: string; accountName: string; ownerId: string | null }[]> {
    const accounts = (await this.accountsService.list()).filter(
      (account) => account.type === AccountType.INVESTMENT && account.isActive(),
    );
    const end = ReferenceMonth.fromIsoDate(month).plusMonths(1).toIsoDate();
    const lastDay = new Date(Date.parse(`${end}T00:00:00Z`) - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const covered = await this.repository.withSnapshotBetween(
      accounts.map((account) => account.id),
      month,
      lastDay,
    );
    return accounts
      .filter((account) => !covered.has(account.id))
      .map((account) => ({
        accountId: account.id,
        accountName: account.nickname,
        ownerId: account.ownerId,
      }));
  }

  public async detail(accountId: string): Promise<InvestmentAccountDetail> {
    const account = await this.investmentAccount(accountId);
    const [balances, months, snapshots, movements] = await Promise.all([
      this.balances([account.id]),
      this.months(),
      this.repository.listSnapshots(account.id),
      this.repository.listMovements(account.id),
    ]);
    return {
      balance: balances[0]!,
      months: months.filter((month) => month.accountId === account.id),
      snapshots,
      movements,
    };
  }

  public async saveSnapshot(
    accountId: string,
    body: SaveInvestmentSnapshotBody,
    context: RequestContext,
  ): Promise<InvestmentSnapshot> {
    const account = await this.investmentAccount(accountId, true);
    this.assertDate(account, body.snapshotDate);
    if (body.snapshotDate > todayInSaoPaulo(this.clock.now())) {
      throw new ValidationFailedException([
        'snapshotDate: o retrato não pode ser de um dia futuro',
      ]);
    }
    return this.repository.saveSnapshot(
      this.idGenerator.generate(),
      account.id,
      body.snapshotDate,
      body.balanceCents,
      context.userId,
    );
  }

  public async deleteSnapshot(accountId: string, snapshotId: string): Promise<void> {
    // Excluir vale também na caixinha arquivada: arquivar só impede o que é novo.
    const account = await this.investmentAccount(accountId);
    if (!(await this.repository.deleteSnapshot(account.id, snapshotId))) {
      throw new EntityNotFoundException('o retrato');
    }
  }

  public async createMovement(
    accountId: string,
    body: CreateInvestmentMovementBody,
    context: RequestContext,
  ): Promise<InvestmentMovement> {
    const account = await this.investmentAccount(accountId, true);
    this.assertDate(account, body.movementDate);
    const data = await this.movementData(account, body);
    await this.repository.createMovement(data, context.userId);
    const movements = await this.repository.listMovements(account.id);
    return movements.find((movement) => movement.id === data.id)!;
  }

  public async archiveMovement(
    accountId: string,
    movementId: string,
    context: RequestContext,
  ): Promise<void> {
    // Excluir vale também na caixinha arquivada (as duas pontas saem juntas).
    const account = await this.investmentAccount(accountId);
    if (!(await this.repository.archiveMovement(account.id, movementId, context.userId))) {
      throw new EntityNotFoundException('o movimento');
    }
  }

  private async investmentAccount(accountId: string, forWrite = false): Promise<Account> {
    const account = await this.accountsService.getById(accountId);
    if (account.type !== AccountType.INVESTMENT) {
      throw new ValidationFailedException(['accountId: a conta não é de investimento']);
    }
    if (forWrite && !account.isActive()) {
      throw new AccountArchivedException();
    }
    return account;
  }

  private assertDate(account: Account, date: string): void {
    if (date < account.openingBalanceDate) {
      throw new TransactionBeforeOpeningBalanceException();
    }
  }

  /** Regras do UC-50 por tipo e montagem do movimento (e das pontas). */
  private async movementData(
    account: Account,
    body: CreateInvestmentMovementBody,
  ): Promise<InvestmentMovementData> {
    const incomeTax = body.incomeTaxCents ?? 0;
    const iof = body.iofCents ?? 0;
    const description = body.description?.trim() || null;
    const base = {
      id: this.idGenerator.generate(),
      accountId: account.id,
      kind: body.kind,
      movementDate: body.movementDate,
      grossCents: body.grossCents,
      incomeTaxCents: incomeTax,
      iofCents: iof,
      description,
    };

    if (body.kind === InvestmentMovementKind.ADJUSTMENT) {
      const problems = [
        ...(body.grossCents === 0 ? ['grossCents: o ajuste não pode ser zero'] : []),
        ...(incomeTax !== 0 || iof !== 0 ? ['incomeTaxCents: IR e IOF só no resgate'] : []),
        ...(body.counterpartAccountId ? ['counterpartAccountId: o ajuste não usa conta'] : []),
      ];
      if (problems.length > 0) throw new ValidationFailedException(problems);
      return { ...base, transfer: null };
    }

    const deposit = body.kind === InvestmentMovementKind.DEPOSIT;
    const problems = [
      ...(body.grossCents <= 0 ? ['grossCents: informe um valor maior que zero'] : []),
      ...(deposit && (incomeTax !== 0 || iof !== 0)
        ? ['incomeTaxCents: IR e IOF só no resgate']
        : []),
      ...(!deposit && body.grossCents > 0 && incomeTax + iof >= body.grossCents
        ? ['incomeTaxCents: IR e IOF somam o bruto ou mais']
        : []),
      ...(body.counterpartAccountId ? [] : ['counterpartAccountId: escolha a conta corrente']),
    ];
    if (problems.length > 0) throw new ValidationFailedException(problems);

    const counterpart = await this.accountsService.getById(body.counterpartAccountId!);
    if (counterpart.type !== AccountType.CHECKING) {
      throw new ValidationFailedException([
        'counterpartAccountId: aporte e resgate são com uma conta corrente',
      ]);
    }
    if (!counterpart.isActive()) {
      throw new AccountArchivedException();
    }
    this.assertDate(counterpart, body.movementDate);

    const label = deposit ? 'Aporte' : 'Resgate';
    return {
      ...base,
      transfer: {
        id: this.idGenerator.generate(),
        outgoingId: this.idGenerator.generate(),
        incomingId: this.idGenerator.generate(),
        counterpartAccountId: counterpart.id,
        description: description ?? `${label} · ${account.nickname}`,
      },
    };
  }

  private async balances(accountIds: readonly string[]): Promise<InvestmentBalance[]> {
    const [balances, dates] = await Promise.all([
      this.repository.balances(accountIds),
      this.repository.lastSnapshotDates(accountIds),
    ]);
    return accountIds.map((accountId) => ({
      accountId,
      balanceCents: balances.get(accountId) ?? 0,
      snapshotDate: dates.get(accountId) ?? null,
    }));
  }

  private async months(): Promise<InvestmentMonth[]> {
    const current = ReferenceMonth.fromIsoDate(todayInSaoPaulo(this.clock.now()));
    const rows = await this.repository.months(
      current.plusMonths(1 - MONTHS).toIsoDate(),
      current.toIsoDate(),
    );
    return rows.map(withYield);
  }
}
