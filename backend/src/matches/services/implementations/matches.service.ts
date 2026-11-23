import {
  type AcceptMatchBody,
  MatchKind,
  type MatchRef,
  type MatchSuggestion,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { TransactionWriteForbiddenException } from '../../../transactions/exceptions/transaction-write-forbidden/transaction-write-forbidden.exception.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { ITransactionsService } from '../../../transactions/services/i.transactions.service.js';
import { MatchNotAvailableException } from '../../exceptions/match-not-available/match-not-available.exception.js';
import { IMatchesRepository } from '../../repositories/i.matches.repository.js';
import { IMatchesService } from '../i.matches.service.js';

const sameRef = (a: MatchRef, b: MatchRef) =>
  a.kind === b.kind && a.firstId === b.firstId && a.secondId === b.secondId;

@Injectable()
export class MatchesService extends IMatchesService {
  private readonly repository: IMatchesRepository;
  private readonly transactionsService: ITransactionsService;
  private readonly accountsService: IAccountsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IMatchesRepository,
    transactionsService: ITransactionsService,
    accountsService: IAccountsService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.transactionsService = transactionsService;
    this.accountsService = accountsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async list(context: RequestContext): Promise<MatchSuggestion[]> {
    const refs = await this.repository.suggestions(context.userId);
    const suggestions: MatchSuggestion[] = [];
    for (const ref of refs) {
      // Já com a privacidade aplicada (UC-17), como em qualquer leitura de transação.
      const [first, second] = await Promise.all([
        this.transactionsService.getVisible(ref.firstId, context),
        this.transactionsService.getVisible(ref.secondId, context),
      ]);
      suggestions.push({ kind: ref.kind, first, second });
    }
    return suggestions.sort((a, b) =>
      b.first.transactionDate.localeCompare(a.first.transactionDate),
    );
  }

  public async accept(body: AcceptMatchBody, context: RequestContext): Promise<void> {
    await this.assertAvailable(body, context);
    if (body.kind !== MatchKind.TRANSFER) {
      await this.assertCanWrite([body.firstId, body.secondId], context);
    }
    const accepted = await this.repository.accept(body, this.idGenerator.generate(), {
      at: this.clock.nowIso(),
      by: context.userId,
    });
    if (!accepted) {
      throw new ConcurrentModificationException();
    }
  }

  public async dismiss(body: MatchRef, context: RequestContext): Promise<void> {
    await this.assertAvailable(body, context);
    await this.repository.dismiss(
      this.idGenerator.generate(),
      context.userId,
      body.kind,
      body.firstId,
      body.secondId,
      this.clock.nowIso(),
    );
  }

  /** O par precisa ser uma sugestão atual de quem pede (é o que garante que ele vê as duas pontas). */
  private async assertAvailable(ref: MatchRef, context: RequestContext): Promise<void> {
    const current = await this.repository.suggestions(context.userId);
    if (!current.some((candidate) => sameRef(candidate, ref))) {
      throw new MatchNotAvailableException();
    }
  }

  /** G1: numa conta com dono, só o dono altera. */
  private async assertCanWrite(ids: readonly string[], context: RequestContext): Promise<void> {
    for (const id of ids) {
      const transaction = await this.transactionsService.getVisible(id, context);
      const account = await this.accountsService.getById(transaction.accountId);
      if (account.ownerId !== null && account.ownerId !== context.userId) {
        throw new TransactionWriteForbiddenException();
      }
    }
  }
}
