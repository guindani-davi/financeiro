import {
  type Account,
  AccountType,
  type CreateAccountBody,
  type UpdateAccountBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IInstitutionsService } from '../../../institutions/services/i.institutions.service.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { TransactionBeforeOpeningBalanceException } from '../../../transactions/exceptions/transaction-before-opening-balance/transaction-before-opening-balance.exception.js';
import { AccountHasTransactionsException } from '../../exceptions/account-has-transactions/account-has-transactions.exception.js';
import { AccountOwnerInvalidException } from '../../exceptions/account-owner-invalid/account-owner-invalid.exception.js';
import type { AccountChanges } from '../../mappers/account.mapper.js';
import { IAccountsRepository } from '../../repositories/i.accounts.repository.js';
import { IAccountsService } from '../i.accounts.service.js';

/**
 * Dias do cartão (UC-18): só no cartão de crédito, e os dois juntos. Outra conta fica sem dias.
 */
function cardDays(
  type: AccountType,
  closingDay: number | null,
  dueDay: number | null,
): { closingDay: number | null; dueDay: number | null } {
  if (type !== AccountType.CREDIT_CARD) return { closingDay: null, dueDay: null };
  if ((closingDay === null) !== (dueDay === null)) {
    throw new ValidationFailedException([
      'closingDay: informe o dia do fechamento e o do vencimento juntos',
    ]);
  }
  return { closingDay, dueDay };
}

@Injectable()
export class AccountsService extends IAccountsService {
  private readonly repository: IAccountsRepository;
  private readonly institutionsService: IInstitutionsService;
  private readonly usersService: IUsersService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IAccountsRepository,
    institutionsService: IInstitutionsService,
    usersService: IUsersService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.institutionsService = institutionsService;
    this.usersService = usersService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public list(): Promise<Account[]> {
    return this.repository.list();
  }

  public async getById(id: Account['id']): Promise<Account> {
    const account = await this.repository.findById(id);
    if (!account) {
      throw new EntityNotFoundException('a conta');
    }
    return account;
  }

  public async create(body: CreateAccountBody, context: RequestContext): Promise<Account> {
    await this.assertValidOwner(body.ownerId);
    const days = cardDays(body.type, body.closingDay ?? null, body.dueDay ?? null);
    await this.institutionsService.getActiveById(body.institutionId);

    return this.repository.create(
      {
        id: this.idGenerator.generate(),
        ownerId: body.ownerId,
        institutionId: body.institutionId,
        type: body.type,
        nickname: body.nickname.trim(),
        openingBalanceCents: body.openingBalanceCents,
        openingBalanceDate: body.openingBalanceDate,
        ...days,
      },
      context.userId,
    );
  }

  public async update(
    id: Account['id'],
    body: UpdateAccountBody,
    context: RequestContext,
  ): Promise<Account> {
    const current = await this.getById(id);

    if (body.ownerId !== undefined && body.ownerId !== current.ownerId) {
      await this.assertValidOwner(body.ownerId);
    }
    if (body.institutionId !== undefined && body.institutionId !== current.institutionId) {
      await this.institutionsService.getActiveById(body.institutionId);
    }
    await this.assertCompatibleWithTransactions(current, body);

    const type = body.type ?? current.type;
    const days =
      body.closingDay !== undefined || body.dueDay !== undefined || type !== current.type
        ? cardDays(
            type,
            body.closingDay !== undefined ? body.closingDay : current.closingDay,
            body.dueDay !== undefined ? body.dueDay : current.dueDay,
          )
        : null;

    const changes: AccountChanges = {
      ...days,
      ...(body.ownerId !== undefined && { ownerId: body.ownerId }),
      ...(body.institutionId !== undefined && { institutionId: body.institutionId }),
      ...(body.type !== undefined && { type: body.type }),
      ...(body.nickname !== undefined && { nickname: body.nickname.trim() }),
      ...(body.openingBalanceCents !== undefined && {
        openingBalanceCents: body.openingBalanceCents,
      }),
      ...(body.openingBalanceDate !== undefined && {
        openingBalanceDate: body.openingBalanceDate,
      }),
      ...(body.archived !== undefined && { archivedAt: body.archived ? this.clock.now() : null }),
    };

    const updated = await this.repository.update(id, changes, body.updatedAt, context.userId);
    if (!updated) {
      throw new ConcurrentModificationException();
    }
    return updated;
  }

  /**
   * Com lançamentos, dono e tipo não mudam (mudariam a privacidade e o sentido do saldo dos
   * antigos), e a data do saldo inicial não passa do lançamento mais antigo (UC-10).
   */
  private async assertCompatibleWithTransactions(
    current: Account,
    body: UpdateAccountBody,
  ): Promise<void> {
    const changesOwner = body.ownerId !== undefined && body.ownerId !== current.ownerId;
    const changesType = body.type !== undefined && body.type !== current.type;
    const changesDate =
      body.openingBalanceDate !== undefined &&
      body.openingBalanceDate !== current.openingBalanceDate;
    if (!changesOwner && !changesType && !changesDate) {
      return;
    }
    const earliest = await this.repository.earliestTransactionDate(current.id);
    if (earliest === null) {
      return;
    }
    if (changesOwner || changesType) {
      throw new AccountHasTransactionsException();
    }
    if (body.openingBalanceDate !== undefined && earliest < body.openingBalanceDate) {
      throw new TransactionBeforeOpeningBalanceException();
    }
  }

  /** `null` = conta do casal; senão, precisa ser um usuário ativo. */
  private async assertValidOwner(ownerId: string | null): Promise<void> {
    if (ownerId !== null && !(await this.usersService.findActiveById(ownerId))) {
      throw new AccountOwnerInvalidException();
    }
  }
}
