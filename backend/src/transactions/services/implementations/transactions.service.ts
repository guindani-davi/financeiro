import {
  type Account,
  AdjustmentDirection,
  type CreateTransactionBody,
  type ListTransactionsQuery,
  type PaginatedResponse,
  type ReviewBatchBody,
  type ReviewBatchResponse,
  type ReviewTransactionBody,
  type SplitShare,
  type Transaction,
  type TransactionItemBody,
  TransactionSource,
  TransactionType,
  type UpdateTransactionBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { AccountArchivedException } from '../../../accounts/exceptions/account-archived/account-archived.exception.js';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { SubcategoryArchivedException } from '../../../categories/exceptions/subcategory-archived/subcategory-archived.exception.js';
import type { SubcategoryInfo } from '../../../categories/repositories/i.categories.repository.js';
import { ICategoriesService } from '../../../categories/services/i.categories.service.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IPeopleService } from '../../../people/services/i.people.service.js';
import { RefundLinkedException } from '../../../refunds/exceptions/refund-linked/refund-linked.exception.js';
import { RefundLinksInvalidException } from '../../../refunds/exceptions/refund-links-invalid/refund-links-invalid.exception.js';
import { SplitSharesInvalidException } from '../../exceptions/split-shares-invalid/split-shares-invalid.exception.js';
import { ImportedTransactionLockedException } from '../../exceptions/imported-transaction-locked/imported-transaction-locked.exception.js';
import { PrivateItemOnSharedAccountException } from '../../exceptions/private-item-on-shared-account/private-item-on-shared-account.exception.js';
import { SubcategoryKindMismatchException } from '../../exceptions/subcategory-kind-mismatch/subcategory-kind-mismatch.exception.js';
import { TransactionBeforeOpeningBalanceException } from '../../exceptions/transaction-before-opening-balance/transaction-before-opening-balance.exception.js';
import { TransactionItemsNotAllowedException } from '../../exceptions/transaction-items-not-allowed/transaction-items-not-allowed.exception.js';
import { TransactionItemsSumMismatchException } from '../../exceptions/transaction-items-sum-mismatch/transaction-items-sum-mismatch.exception.js';
import type {
  ShareData,
  TransactionData,
  TransactionItemData,
} from '../../mappers/transaction.mapper.js';
import type { TransactionRecord } from '../../models/transaction-record.js';
import { AllowancePrivacyPolicy } from '../../policies/allowance-privacy.policy.js';
import { TransactionWritePolicy } from '../../policies/transaction-write.policy.js';
import { ITransactionsRepository } from '../../repositories/i.transactions.repository.js';
import { type AttachmentAccess, ITransactionsService } from '../i.transactions.service.js';

const DEFAULT_PAGE_LIMIT = 50;

/** `%`, `_` e `\` viram literais no `ILIKE` da função SQL. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

@Injectable()
export class TransactionsService extends ITransactionsService {
  private readonly repository: ITransactionsRepository;
  private readonly accountsService: IAccountsService;
  private readonly categoriesService: ICategoriesService;
  private readonly privacy: AllowancePrivacyPolicy;
  private readonly writePolicy: TransactionWritePolicy;
  private readonly idGenerator: IIdGenerator;
  private readonly peopleService: IPeopleService;

  public constructor(
    repository: ITransactionsRepository,
    accountsService: IAccountsService,
    categoriesService: ICategoriesService,
    privacy: AllowancePrivacyPolicy,
    writePolicy: TransactionWritePolicy,
    idGenerator: IIdGenerator,
    peopleService: IPeopleService,
  ) {
    super();
    this.peopleService = peopleService;
    this.repository = repository;
    this.accountsService = accountsService;
    this.categoriesService = categoriesService;
    this.privacy = privacy;
    this.writePolicy = writePolicy;
    this.idGenerator = idGenerator;
  }

  public async list(
    query: ListTransactionsQuery,
    context: RequestContext,
  ): Promise<PaginatedResponse<Transaction>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_LIMIT;
    const search = query.search?.trim();
    const result = await this.repository.list(
      {
        ...(query.referenceMonth && { referenceMonth: query.referenceMonth }),
        ...(query.dateFrom && { dateFrom: query.dateFrom }),
        ...(query.dateTo && { dateTo: query.dateTo }),
        ...(query.accountId && { accountId: query.accountId }),
        ...(query.owner && { owner: query.owner }),
        ...(query.type && { type: query.type }),
        ...(query.subcategoryId && { subcategoryId: query.subcategoryId }),
        ...(query.reviewStatus && { reviewStatus: query.reviewStatus }),
        ...(search && { search: escapeLike(search) }),
      },
      context.userId,
      page,
      limit,
    );
    return {
      items: result.records.map((record) => this.privacy.redact(record, context.userId)),
      total: result.total,
      page,
      limit,
      totalPages: Math.ceil(result.total / limit),
    };
  }

  public async getAttachmentAccess(
    id: Transaction['id'],
    context: RequestContext,
  ): Promise<AttachmentAccess> {
    const record = await this.findVisibleRecord(id, context);
    return {
      canSee: this.privacy.canSeeAttachments(record, context.userId),
      canWrite: this.writePolicy.canWrite(
        record.accountOwnerId,
        record.transaction.type,
        context.userId,
      ),
    };
  }

  public async getVisible(id: Transaction['id'], context: RequestContext): Promise<Transaction> {
    const record = await this.findVisibleRecord(id, context);
    return this.privacy.redact(record, context.userId);
  }

  public async create(body: CreateTransactionBody, context: RequestContext): Promise<Transaction> {
    const data = await this.prepare(this.idGenerator.generate(), body, context, null);
    await this.repository.create(data, context.userId);
    return this.getVisible(data.id, context);
  }

  public async update(
    id: Transaction['id'],
    body: UpdateTransactionBody,
    context: RequestContext,
  ): Promise<Transaction> {
    const current = await this.findVisibleRecord(id, context);
    this.assertNotTransfer(current);
    this.assertNotImported(current);
    this.writePolicy.assertCanWrite(
      current.accountOwnerId,
      current.transaction.type,
      context.userId,
    );

    const data = await this.prepare(id, body, context, current);
    await this.assertKeepsRefundLinks(current, data);
    if (!(await this.repository.update(data, body.updatedAt, context.userId))) {
      throw new ConcurrentModificationException();
    }
    return this.getVisible(id, context);
  }

  public async review(
    id: Transaction['id'],
    body: ReviewTransactionBody,
    context: RequestContext,
  ): Promise<Transaction> {
    const current = await this.findVisibleRecord(id, context);
    const data = await this.prepareReview(current, body, context);
    await this.assertKeepsRefundLinks(current, data);
    if (!(await this.repository.update(data, body.updatedAt, context.userId))) {
      throw new ConcurrentModificationException();
    }
    await this.propagateToInstallments(data, context);
    return this.getVisible(id, context);
  }

  public async reviewBatch(
    body: ReviewBatchBody,
    context: RequestContext,
  ): Promise<ReviewBatchResponse> {
    const ids = body.transactions.map((entry) => entry.id);
    if (new Set(ids).size !== ids.length) {
      throw new ValidationFailedException(['transactions: há transações repetidas']);
    }

    // Valida todas antes de gravar a primeira.
    const prepared: { data: TransactionData; updatedAt: string }[] = [];
    for (const entry of body.transactions) {
      const record = await this.findVisibleRecord(entry.id, context);
      const transaction = record.transaction;
      const takesItems = transaction.hasItems();
      if (body.subcategoryId !== null && !takesItems) {
        throw new ValidationFailedException([
          'subcategoryId: só despesas e receitas recebem subcategoria',
        ]);
      }
      if (body.subcategoryId === null && takesItems) {
        throw new ValidationFailedException([
          'subcategoryId: escolha a subcategoria das despesas e receitas',
        ]);
      }
      const items: TransactionItemBody[] =
        body.subcategoryId === null
          ? []
          : [{ subcategoryId: body.subcategoryId, amountCents: Math.abs(transaction.amountCents) }];
      const data = await this.prepareReview(
        record,
        {
          type: transaction.type as ReviewTransactionBody['type'],
          referenceMonth: transaction.referenceMonth,
          description: transaction.description,
          items,
          updatedAt: entry.updatedAt,
        },
        context,
      );
      await this.assertKeepsRefundLinks(record, data);
      prepared.push({ data, updatedAt: entry.updatedAt });
    }

    for (const { data, updatedAt } of prepared) {
      if (!(await this.repository.update(data, updatedAt, context.userId))) {
        throw new ConcurrentModificationException();
      }
    }
    return { reviewed: prepared.length };
  }

  public async archive(
    id: Transaction['id'],
    updatedAt: Transaction['updatedAt'],
    context: RequestContext,
  ): Promise<void> {
    const current = await this.findVisibleRecord(id, context);
    this.assertNotTransfer(current);
    this.assertNotImported(current);
    this.writePolicy.assertCanWrite(
      current.accountOwnerId,
      current.transaction.type,
      context.userId,
    );
    if (!(await this.repository.archive(id, updatedAt, context.userId))) {
      throw new ConcurrentModificationException();
    }
  }

  private async findVisibleRecord(
    id: Transaction['id'],
    context: RequestContext,
  ): Promise<TransactionRecord> {
    const record = await this.repository.findById(id);
    if (!record || record.archivedAt !== null || !this.privacy.isVisible(record, context.userId)) {
      throw new EntityNotFoundException('a transação');
    }
    return record;
  }

  /** Transferências têm as duas pontas e rota própria (PR 5). */
  private assertNotTransfer(record: TransactionRecord): void {
    if (record.transaction.type === TransactionType.TRANSFER) {
      throw new ValidationFailedException([
        'type: transferências são editadas e excluídas pela rota de transferências',
      ]);
    }
  }

  /** Importadas passam pela revisão: conta, data e valor são do banco (G12). */
  private assertNotImported(record: TransactionRecord): void {
    if (record.transaction.source === TransactionSource.OPEN_FINANCE) {
      throw new ImportedTransactionLockedException();
    }
  }

  /** Regras da revisão (UC-23). Conta, data e valor ficam os do banco. */
  private async prepareReview(
    current: TransactionRecord,
    body: ReviewTransactionBody,
    context: RequestContext,
  ): Promise<TransactionData> {
    const transaction = current.transaction;
    if (transaction.source !== TransactionSource.OPEN_FINANCE) {
      throw new ValidationFailedException(['id: só transações importadas passam pela revisão']);
    }
    this.writePolicy.assertCanWrite(current.accountOwnerId, transaction.type, context.userId);
    if (
      (body.type === TransactionType.EXPENSE && transaction.amountCents > 0) ||
      ((body.type === TransactionType.INCOME || body.type === TransactionType.REFUND) &&
        transaction.amountCents < 0)
    ) {
      throw new ValidationFailedException([
        'type: despesa sai da conta e receita entra; o valor do banco não combina com o tipo',
      ]);
    }

    const takesItems =
      body.type === TransactionType.EXPENSE || body.type === TransactionType.INCOME;
    if (!takesItems && body.items.length > 0) {
      throw new TransactionItemsNotAllowedException();
    }
    if (takesItems) {
      const itemsTotal = body.items.reduce((sum, item) => sum + item.amountCents, 0);
      if (body.items.length === 0 || itemsTotal !== Math.abs(transaction.amountCents)) {
        throw new TransactionItemsSumMismatchException();
      }
      const account = await this.accountsService.getById(transaction.accountId);
      const infos = await this.assertSubcategories(body.type, body.items, account, current);
      await this.assertShares(body.type, body.items, infos, current);
    } else if (body.items.some((item) => (item.shares ?? []).length > 0)) {
      throw new SplitSharesInvalidException();
    }

    return {
      id: transaction.id,
      accountId: transaction.accountId,
      type: body.type,
      transactionDate: transaction.transactionDate,
      referenceMonth: body.referenceMonth,
      amountCents: transaction.amountCents,
      description: body.description.trim(),
      items: this.toItems(body.items, current),
    };
  }

  /** Regras de negócio do lançamento (UC-12, UC-13) e montagem dos dados já com o sinal. */
  private async prepare(
    id: string,
    body: CreateTransactionBody,
    context: RequestContext,
    current: TransactionRecord | null,
  ): Promise<TransactionData> {
    const account = await this.accountsService.getById(body.accountId);
    const movesToAccount = current?.transaction.accountId !== account.id;
    if (movesToAccount && !account.isActive()) {
      throw new AccountArchivedException();
    }
    this.writePolicy.assertCanWrite(account.ownerId, body.type, context.userId);
    if (body.transactionDate < account.openingBalanceDate) {
      throw new TransactionBeforeOpeningBalanceException();
    }

    this.assertItemsShape(body);
    const infos = await this.assertSubcategories(body.type, body.items, account, current);
    await this.assertShares(body.type, body.items, infos, current);

    const itemsTotal = body.items.reduce((sum, item) => sum + item.amountCents, 0);
    if (
      body.type !== TransactionType.ADJUSTMENT &&
      body.type !== TransactionType.REFUND &&
      itemsTotal !== body.amountCents
    ) {
      throw new TransactionItemsSumMismatchException();
    }

    return {
      id,
      accountId: account.id,
      type: body.type,
      transactionDate: body.transactionDate,
      referenceMonth: body.referenceMonth,
      amountCents: this.signedAmount(body),
      description: body.description.trim(),
      items: this.toItems(body.items, current),
    };
  }

  private assertItemsShape(body: CreateTransactionBody): void {
    if (body.type === TransactionType.REFUND) {
      if (body.items.length > 0) {
        throw new TransactionItemsNotAllowedException();
      }
      if (body.adjustmentDirection !== undefined) {
        throw new ValidationFailedException(['adjustmentDirection: só existe no ajuste']);
      }
      return;
    }
    if (body.type === TransactionType.ADJUSTMENT) {
      if (body.items.length > 0) {
        throw new TransactionItemsNotAllowedException();
      }
      if (body.adjustmentDirection === undefined) {
        throw new ValidationFailedException([
          'adjustmentDirection: informe se o ajuste aumenta ou diminui o saldo',
        ]);
      }
      return;
    }
    if (body.adjustmentDirection !== undefined) {
      throw new ValidationFailedException(['adjustmentDirection: só existe no ajuste']);
    }
    if (body.items.length === 0) {
      throw new TransactionItemsSumMismatchException();
    }
  }

  private async assertSubcategories(
    type: TransactionType,
    items: readonly TransactionItemBody[],
    account: Account,
    current: TransactionRecord | null,
  ): Promise<SubcategoryInfo[]> {
    const ids = [...new Set(items.map((item) => item.subcategoryId))];
    const infos = await this.categoriesService.findSubcategoryInfo(ids);
    // Na edição, itens que já usavam uma subcategoria hoje arquivada podem continuar com ela.
    const alreadyUsed = new Set(current?.transaction.items.map((item) => item.subcategoryId));

    for (const id of ids) {
      const info = infos.find((candidate) => candidate.subcategory.id === id);
      if (!info) {
        throw new EntityNotFoundException('a subcategoria');
      }
      if (info.kind.toString() !== type.toString()) {
        throw new SubcategoryKindMismatchException();
      }
      if (!info.isActive && !alreadyUsed.has(id)) {
        throw new SubcategoryArchivedException();
      }
      if (info.subcategory.isPrivate && account.isShared()) {
        throw new PrivateItemOnSharedAccountException();
      }
    }
    return infos;
  }

  /**
   * Rateio (UC-41): só em despesa, fora da mesada (G23), uma parte por pessoa, a soma até o
   * valor do item e com pessoas ativas (ou que já estavam no rateio, na edição).
   */
  private async assertShares(
    type: TransactionType,
    items: readonly TransactionItemBody[],
    infos: readonly SubcategoryInfo[],
    current: TransactionRecord | null,
  ): Promise<void> {
    const withShares = items.filter((item) => (item.shares ?? []).length > 0);
    if (withShares.length === 0) return;
    if (type !== TransactionType.EXPENSE) throw new SplitSharesInvalidException();

    const personIds = new Set<string>();
    for (const item of withShares) {
      const shares = item.shares ?? [];
      const info = infos.find((candidate) => candidate.subcategory.id === item.subcategoryId);
      const total = shares.reduce((sum, share) => sum + share.expectedAmountCents, 0);
      const unique = new Set(shares.map((share) => share.personId));
      if (
        info?.subcategory.isPrivate ||
        total > item.amountCents ||
        unique.size !== shares.length
      ) {
        throw new SplitSharesInvalidException();
      }
      for (const id of unique) personIds.add(id);
    }

    const alreadyUsed = new Set(
      current?.transaction.items.flatMap((item) => item.shares.map((share) => share.personId)),
    );
    const people = await this.peopleService.findByIds([...personIds]);
    for (const id of personIds) {
      const person = people.find((candidate) => candidate.id === id);
      if (!person || (person.archived && !alreadyUsed.has(id))) {
        throw new SplitSharesInvalidException();
      }
    }
  }

  /**
   * Itens e partes a gravar. Na edição, o item que veio com o id de um item atual o mantém, e a
   * parte da mesma pessoa no mesmo item também: os reembolsos vinculados continuam valendo.
   */
  private toItems(
    items: readonly TransactionItemBody[],
    current: TransactionRecord | null,
  ): TransactionItemData[] {
    const currentItems = new Map(current?.transaction.items.map((item) => [item.id, item]));
    const used = new Set<string>();
    return items.map((item) => {
      const kept =
        item.id !== undefined && !used.has(item.id) ? currentItems.get(item.id) : undefined;
      if (kept) used.add(kept.id);
      return {
        id: kept?.id ?? this.idGenerator.generate(),
        subcategoryId: item.subcategoryId,
        amountCents: item.amountCents,
        notes: item.notes?.trim() || null,
        shares: this.toShares(item.shares ?? [], kept?.id, current),
      };
    });
  }

  private toShares(
    shares: readonly SplitShare[],
    keptItemId: string | undefined,
    current: TransactionRecord | null,
  ): ShareData[] {
    return shares.map((share) => ({
      id:
        (keptItemId && current?.shareIds?.get(`${keptItemId}:${share.personId}`)) ||
        this.idGenerator.generate(),
      personId: share.personId,
      expectedAmountCents: share.expectedAmountCents,
    }));
  }

  /**
   * Reembolsos vinculados (UC-42): o reembolso com vínculos não muda de tipo, e o item que um
   * estorno abate não some nem deixa de ser despesa. Os valores o banco confere.
   */
  private async assertKeepsRefundLinks(
    current: TransactionRecord,
    data: TransactionData,
  ): Promise<void> {
    const before = current.transaction;
    const linked = await this.repository.refundLinkedIds(
      before.id,
      before.items.map((item) => item.id),
      [...(current.shareIds?.values() ?? [])],
    );
    if (linked.hasRefundLinks && data.type !== TransactionType.REFUND) {
      throw new RefundLinkedException();
    }
    const kept = new Set(data.items.map((item) => item.id));
    if (
      linked.linkedItemIds.length > 0 &&
      (data.type !== TransactionType.EXPENSE ||
        linked.linkedItemIds.some((itemId) => !kept.has(itemId)))
    ) {
      throw new RefundLinkedException();
    }
    // A parte (item + pessoa) que recebeu reembolso ou tem baixa continua existindo.
    const settled = new Set(linked.settledShareIds);
    const keptShares = new Set(
      data.items.flatMap((item) => item.shares.map((share) => `${item.id}:${share.personId}`)),
    );
    for (const [key, shareId] of current.shareIds ?? []) {
      if (settled.has(shareId) && !keptShares.has(key)) {
        throw new RefundLinkedException();
      }
    }
  }

  /**
   * Compra parcelada (decisão de 2026-11-27): o rateio de uma parcela vale para as outras da
   * mesma compra. Copia os itens e as partes (as parcelas têm o mesmo valor) quando a salva ou
   * alguma outra tem rateio. Uma parcela que mudou ao mesmo tempo fica como está.
   */
  private async propagateToInstallments(
    saved: TransactionData,
    context: RequestContext,
  ): Promise<void> {
    const ids = await this.repository.installmentSiblingIds(saved.id);
    if (ids.length === 0) return;
    const siblings = (await Promise.all(ids.map((id) => this.repository.findById(id)))).filter(
      (record): record is TransactionRecord => record !== null && record.archivedAt === null,
    );
    const hasShares = (items: readonly { shares: readonly unknown[] }[]) =>
      items.some((item) => item.shares.length > 0);
    if (
      !hasShares(saved.items) &&
      !siblings.some((record) => hasShares(record.transaction.items))
    ) {
      return;
    }
    for (const record of siblings) {
      const sibling = record.transaction;
      const data: TransactionData = {
        id: sibling.id,
        accountId: sibling.accountId,
        type: saved.type,
        transactionDate: sibling.transactionDate,
        referenceMonth: sibling.referenceMonth,
        amountCents: sibling.amountCents,
        description: sibling.description,
        // O item na mesma posição e a parte da mesma pessoa mantêm os ids da parcela.
        items: saved.items.map((item, index) => {
          const kept = sibling.items[index];
          return {
            ...item,
            id: kept?.id ?? this.idGenerator.generate(),
            shares: this.toShares(item.shares, kept?.id, record),
          };
        }),
      };
      try {
        await this.assertKeepsRefundLinks(record, data);
        await this.repository.update(data, sibling.updatedAt, context.userId);
      } catch (error) {
        // Parcela com reembolso que a cópia quebraria: fica como está.
        if (
          !(error instanceof RefundLinkedException) &&
          !(error instanceof RefundLinksInvalidException)
        ) {
          throw error;
        }
      }
    }
  }

  /** G3: o usuário digita sem sinal; o tipo (ou o sentido do ajuste) decide. */
  private signedAmount(body: CreateTransactionBody): number {
    switch (body.type) {
      case TransactionType.EXPENSE:
        return -body.amountCents;
      case TransactionType.INCOME:
      case TransactionType.REFUND:
        return body.amountCents;
      case TransactionType.ADJUSTMENT:
        return body.adjustmentDirection === AdjustmentDirection.DECREASE
          ? -body.amountCents
          : body.amountCents;
    }
  }
}
