import {
  type OpenShare,
  type RefundDetail,
  type RefundLinkBody,
  RefundLinkKind,
  type RefundPurchaseItem,
  type RefundSuggestion,
  type RefundSuggestionBody,
  RefundSuggestionKind,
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
import { MatchNotAvailableException } from '../../../matches/exceptions/match-not-available/match-not-available.exception.js';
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
import {
  IRefundsRepository,
  type RefundSuggestionRef,
} from '../../repositories/i.refunds.repository.js';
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

  public async suggestions(context: RequestContext): Promise<RefundSuggestion[]> {
    const refs = await this.repository.suggestions(context.userId);
    const suggestions: RefundSuggestion[] = [];
    for (const ref of refs) {
      const suggestion = await this.build(ref, context);
      if (suggestion) suggestions.push(suggestion);
    }
    return suggestions.sort((a, b) =>
      b.refund.transactionDate.localeCompare(a.refund.transactionDate),
    );
  }

  public async acceptSuggestion(
    body: RefundSuggestionBody,
    context: RequestContext,
  ): Promise<RefundDetail> {
    const suggestion = await this.findSuggestion(body, context);
    if (!suggestion) throw new MatchNotAvailableException();
    let refund = suggestion.refund;
    if (body.updatedAt !== undefined && body.updatedAt !== refund.updatedAt) {
      throw new ConcurrentModificationException();
    }
    await this.writableRefund(refund.id, context, false);

    // Receita importada a revisar: aceitar a sugestão a revisa como reembolso.
    if (refund.type !== TransactionType.REFUND) {
      refund = await this.transactionsService.review(
        refund.id,
        {
          type: TransactionType.REFUND,
          referenceMonth: refund.referenceMonth,
          description: refund.description,
          items: [],
          updatedAt: refund.updatedAt,
        },
        context,
      );
    }
    const current = await this.repository.findLinks(refund.id);
    await this.save(refund, [...current, ...suggestion.links], refund.updatedAt, context);
    return this.get(refund.id, context);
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

  public async dismissSuggestion(
    body: RefundSuggestionBody,
    context: RequestContext,
  ): Promise<void> {
    const refs = await this.repository.suggestions(context.userId);
    if (!refs.some((ref) => ref.refundId === body.refundId && ref.targetKey === body.targetKey)) {
      throw new MatchNotAvailableException();
    }
    await this.repository.dismiss(
      this.idGenerator.generate(),
      context.userId,
      body.refundId,
      body.targetKey,
      { at: this.clock.nowIso(), by: context.userId },
    );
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

  private async findSuggestion(
    body: RefundSuggestionBody,
    context: RequestContext,
  ): Promise<RefundSuggestion | null> {
    const refs = await this.repository.suggestions(context.userId);
    const ref = refs.find(
      (candidate) => candidate.refundId === body.refundId && candidate.targetKey === body.targetKey,
    );
    return ref ? this.build(ref, context) : null;
  }

  /** Monta a sugestão com a distribuição proposta; `null` quando não sobra nada a vincular. */
  private async build(
    ref: RefundSuggestionRef,
    context: RequestContext,
  ): Promise<RefundSuggestion | null> {
    const refund = await this.transactionsService.getVisible(ref.refundId, context);
    const current =
      refund.type === TransactionType.REFUND ? await this.repository.findLinks(refund.id) : [];
    const remaining = remainingCents(refund.amountCents, current);
    if (remaining <= 0) return null;

    if (ref.kind === RefundSuggestionKind.PERSON && ref.personId) {
      const [person] = await this.peopleService.findByIds([ref.personId]);
      const links = allocateToShares(remaining, await this.repository.openShares(ref.personId));
      if (!person || links.length === 0) return null;
      return { kind: ref.kind, refund, targetKey: ref.targetKey, targetLabel: person.name, links };
    }
    if (ref.kind === RefundSuggestionKind.PURCHASE && ref.purchaseId) {
      const items = (await this.repository.purchaseItems(context.userId, refund.id)).filter(
        (item) => item.transactionId === ref.purchaseId,
      );
      const links = allocateToItems(remaining, items);
      if (items.length === 0 || links.length === 0) return null;
      return {
        kind: ref.kind,
        refund,
        targetKey: ref.targetKey,
        targetLabel: items[0]!.description,
        links,
      };
    }
    return null;
  }
}
