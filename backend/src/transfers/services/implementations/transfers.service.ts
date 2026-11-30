import {
  AccountType,
  type CreateTransferBody,
  type Transfer,
  type UpdateTransferBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { AccountArchivedException } from '../../../accounts/exceptions/account-archived/account-archived.exception.js';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { TransactionBeforeOpeningBalanceException } from '../../../transactions/exceptions/transaction-before-opening-balance/transaction-before-opening-balance.exception.js';
import { TransferSameAccountException } from '../../exceptions/transfer-same-account/transfer-same-account.exception.js';
import type { TransferData } from '../../mappers/transfer.mapper.js';
import { ITransfersRepository } from '../../repositories/i.transfers.repository.js';
import { ITransfersService } from '../i.transfers.service.js';

@Injectable()
export class TransfersService extends ITransfersService {
  private readonly repository: ITransfersRepository;
  private readonly accountsService: IAccountsService;
  private readonly idGenerator: IIdGenerator;

  public constructor(
    repository: ITransfersRepository,
    accountsService: IAccountsService,
    idGenerator: IIdGenerator,
  ) {
    super();
    this.repository = repository;
    this.accountsService = accountsService;
    this.idGenerator = idGenerator;
  }

  public async getById(id: Transfer['id']): Promise<Transfer> {
    const transfer = await this.repository.findById(id);
    if (!transfer) {
      throw new EntityNotFoundException('a transferência');
    }
    return transfer;
  }

  public async create(body: CreateTransferBody, context: RequestContext): Promise<Transfer> {
    await this.assertAccounts(body, null);
    const data: TransferData = {
      id: this.idGenerator.generate(),
      outgoingId: this.idGenerator.generate(),
      incomingId: this.idGenerator.generate(),
      ...this.fields(body),
    };
    await this.repository.create(data, context.userId);
    return this.getById(data.id);
  }

  public async update(
    id: Transfer['id'],
    body: UpdateTransferBody,
    context: RequestContext,
  ): Promise<Transfer> {
    const current = await this.getById(id);
    await this.assertAccounts(body, current);
    const updated = await this.repository.update(
      {
        id,
        outgoingId: current.outgoingTransactionId,
        incomingId: current.incomingTransactionId,
        ...this.fields(body),
      },
      body.updatedAt,
      context.userId,
    );
    if (!updated) {
      throw new ConcurrentModificationException();
    }
    return this.getById(id);
  }

  public async archive(
    id: Transfer['id'],
    updatedAt: Transfer['updatedAt'],
    context: RequestContext,
  ): Promise<void> {
    const transfer = await this.getById(id);
    // Aporte, resgate e amortização extra só saem pela própria tela.
    for (const accountId of [transfer.fromAccountId, transfer.toAccountId]) {
      assertNotManaged((await this.accountsService.getById(accountId)).type);
    }
    if (!(await this.repository.archive(id, updatedAt, context.userId))) {
      throw new ConcurrentModificationException();
    }
  }

  /**
   * Contas diferentes; conta nova precisa estar ativa (na edição, a que já era usada pode estar
   * arquivada); a data não pode ser anterior ao saldo inicial de nenhuma das duas.
   */
  private async assertAccounts(body: CreateTransferBody, current: Transfer | null): Promise<void> {
    if (body.fromAccountId === body.toAccountId) {
      throw new TransferSameAccountException();
    }
    const alreadyUsed = new Set([current?.fromAccountId, current?.toAccountId]);
    for (const accountId of [body.fromAccountId, body.toAccountId]) {
      const account = await this.accountsService.getById(accountId);
      assertNotManaged(account.type);
      if (!account.isActive() && !alreadyUsed.has(account.id)) {
        throw new AccountArchivedException();
      }
      if (body.transactionDate < account.openingBalanceDate) {
        throw new TransactionBeforeOpeningBalanceException();
      }
    }
  }

  private fields(body: CreateTransferBody) {
    return {
      fromAccountId: body.fromAccountId,
      toAccountId: body.toAccountId,
      amountCents: body.amountCents,
      transactionDate: body.transactionDate,
      referenceMonth: body.referenceMonth,
      description: body.description.trim(),
    };
  }
}

/** A caixinha e o financiamento têm telas próprias para o dinheiro que entra e sai deles. */
function assertNotManaged(type: AccountType): void {
  if (type === AccountType.INVESTMENT) {
    throw new ValidationFailedException([
      'accountId: aporte e resgate da caixinha são lançados em Patrimônio › Investimentos',
    ]);
  }
  if (type === AccountType.FINANCING) {
    throw new ValidationFailedException([
      'accountId: a amortização extra é lançada em Patrimônio › Financiamento',
    ]);
  }
}
