import {
  type OpenShare,
  type RefundDetail,
  type RefundLinkBody,
  RefundLinkKind,
  type RefundPurchaseItem,
  type SaveRefundLinksBody,
  type Transaction,
  TransactionType,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IPeopleService } from '../../../people/services/i.people.service.js';
import { TransactionWriteForbiddenException } from '../../../transactions/exceptions/transaction-write-forbidden/transaction-write-forbidden.exception.js';
import { ITransactionsService } from '../../../transactions/services/i.transactions.service.js';
import { RefundLinksInvalidException } from '../../exceptions/refund-links-invalid/refund-links-invalid.exception.js';
import {
  allocateToItems,
  allocateToShares,
  mergeLinks,
  refundLink,
  remainingCents,
} from '../../policies/refund-allocation.js';
import { IRefundsRepository } from '../../repositories/i.refunds.repository.js';
import { IRefundsService } from '../i.refunds.service.js';

@Injectable()
export class RefundsService extends IRefundsService {
  private readonly repository: IRefundsRepository;
  private readonly transactionsService: ITransactionsService;
  private readonly peopleService: IPeopleService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IRefundsRepository,
    transactionsService: ITransactionsService,
    peopleService: IPeopleService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.transactionsService = transactionsService;
    this.peopleService = peopleService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async get(id: string, context: RequestContext): Promise<RefundDetail> {
    const transaction = await this.transactionsService.getVisible(id, context);
    const access = await this.transactionsService.getAttachmentAccess(id, context);
    return {
      transaction,
      links: transaction.type === TransactionType.REFUND ? await this.repository.findLinks(id) : [],
      canEdit: access.canWrite,
    };
  }

  public async saveLinks(
    id: string,
    body: SaveRefundLinksBody,
    context: RequestContext,
  ): Promise<RefundDetail> {
    const transaction = await this.writableRefund(id, context);
    await this.save(transaction, body.links, body.updatedAt, context);
    return this.get(id, context);
  }

  public openShares(personId: string): Promise<OpenShare[]> {
    return this.repository.openShares(personId);
  }

  public async purchaseItems(id: string, context: RequestContext): Promise<RefundPurchaseItem[]> {
    await this.transactionsService.getVisible(id, context);
    return this.repository.purchaseItems(context.userId, id);
  }

  public async applyCredit(personId: string, context: RequestContext): Promise<number> {
    let applied = 0;
    for (const credit of await this.repository.creditRefunds(personId)) {
      const refund = await this.transactionsService.getVisible(credit.refundId, context);
      const access = await this.transactionsService.getAttachmentAccess(refund.id, context);
      if (!access.canWrite) continue;
      const shares = await this.repository.openShares(personId);
      const moved = allocateToShares(credit.amountCents, shares);
      const total = moved.reduce((sum, link) => sum + link.amountCents, 0);
      if (total === 0) break;

      const links = (await this.repository.findLinks(refund.id)).flatMap(
        (link): RefundLinkBody[] => {
          if (link.kind !== RefundLinkKind.CREDIT || link.personId !== personId) return [link];
          const left = link.amountCents - total;
          return left > 0 ? [{ ...link, amountCents: left }] : [];
        },
      );
      await this.save(refund, [...links, ...moved], refund.updatedAt, context);
      applied += total;
    }
    return applied;
  }

  /** Reembolso que quem pede pode alterar (G1). `requireRefund` = já do tipo reembolso. */
  private async writableRefund(
    id: string,
    context: RequestContext,
    requireRefund = true,
  ): Promise<Transaction> {
    const transaction = await this.transactionsService.getVisible(id, context);
    const access = await this.transactionsService.getAttachmentAccess(id, context);
    if (!access.canWrite) throw new TransactionWriteForbiddenException();
    if (requireRefund && transaction.type !== TransactionType.REFUND) {
      throw new ValidationFailedException(['id: só reembolsos recebem vínculos']);
    }
    return transaction;
  }

  private async save(
    refund: Transaction,
    links: readonly RefundLinkBody[],
    updatedAt: string,
    context: RequestContext,
  ): Promise<void> {
    // Só o alvo do tipo vale; os outros campos são ignorados.
    const merged = mergeLinks(
      links.map((link) => {
        const target = {
          [RefundLinkKind.SHARE]: link.splitShareId,
          [RefundLinkKind.ITEM]: link.transactionItemId,
          [RefundLinkKind.CREDIT]: link.personId,
          [RefundLinkKind.INCOME]: link.incomeSubcategoryId,
        }[link.kind];
        if (!target) {
          throw new ValidationFailedException(['links: cada vínculo precisa do alvo do seu tipo']);
        }
        return refundLink(link.kind, target, link.amountCents);
      }),
    );
    if (remainingCents(refund.amountCents, merged) < 0) {
      throw new RefundLinksInvalidException();
    }
    const saved = await this.repository.saveLinks(
      refund.id,
      merged.map((link) => ({ ...link, id: this.idGenerator.generate() })),
      updatedAt,
      { at: this.clock.nowIso(), by: context.userId },
    );
    if (!saved) throw new ConcurrentModificationException();
  }
}
