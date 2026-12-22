import {
  type Account,
  AccountType,
  addMonthsToDate,
  cardBillMonth,
  AdjustmentDirection,
  type CreateTransactionBody,
  type ListTransactionsQuery,
  type TransactionListResponse,
  type SplitShare,
  type Transaction,
  TRANSACTIONS_PAGE_LIMIT_MAX,
  type TransactionItemBody,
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
import { transactionsCsv } from '../../policies/transactions-csv.js';
import { scaleItems, splitInstallments } from '../../policies/installments.js';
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
  ): Promise<TransactionListResponse> {
    this.assertListQuery(query);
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
        ...(query.categoryId && { categoryId: query.categoryId }),
        ...(query.amountMinCents !== undefined && { amountMinCents: query.amountMinCents }),
        ...(query.amountMaxCents !== undefined && { amountMaxCents: query.amountMaxCents }),
        ...(query.personId && { personId: query.personId }),
        ...(search && { search: escapeLike(search) }),
      },
      context.userId,
      page,
      limit,
    );
    return {
      items: result.records.map((record) => this.privacy.redact(record, context.userId)),
      total: result.total,
      sumCents: result.sumCents,
      page,
      limit,
      totalPages: Math.ceil(result.total / limit),
    };
  }

  /** Filtros que dependem um do outro (UC-16): o período é o mês ou as datas, e as faixas em ordem. */
  private assertListQuery(query: ListTransactionsQuery): void {
    const errors: string[] = [];
    if (query.referenceMonth && (query.dateFrom || query.dateTo)) {
      errors.push('referenceMonth: use o mês ou as datas, não os dois');
    }
    if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo) {
      errors.push('dateTo: a data final deve ser igual ou depois da inicial');
    }
    if (
      query.amountMinCents !== undefined &&
      query.amountMaxCents !== undefined &&
      query.amountMinCents > query.amountMaxCents
    ) {
      errors.push('amountMaxCents: o valor máximo deve ser igual ou maior que o mínimo');
    }
    if (errors.length > 0) throw new ValidationFailedException(errors);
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
    const count = body.installmentCount ?? 1;
    if (count > 1) {
      await this.assertInstallmentsAllowed(data);
      for (const parcel of this.installments(data, count)) {
        await this.repository.create(parcel, context.userId);
      }
    } else {
      await this.repository.create(data, context.userId);
    }
    return this.getVisible(data.id, context);
  }

  /** Compra parcelada (UC-18): só despesa de cartão. */
  private async assertInstallmentsAllowed(data: TransactionData): Promise<void> {
    const account = await this.accountsService.getById(data.accountId);
    if (data.type !== TransactionType.EXPENSE || account.type !== AccountType.CREDIT_CARD) {
      throw new ValidationFailedException([
        'installmentCount: só uma despesa no cartão de crédito pode ser parcelada',
      ]);
    }
  }

  /**
   * As parcelas de uma compra (UC-18): a primeira na competência e na data informadas, cada
   * próxima um mês depois. Valor dividido em partes iguais (o resto na primeira), itens e partes
   * de pessoas na mesma proporção.
   */
  private installments(data: TransactionData, count: number): TransactionData[] {
    const amounts = splitInstallments(Math.abs(data.amountCents), count);
    return amounts.map((amount, index) => {
      const items = scaleItems(data.items, amount);
      return {
        ...data,
        id: index === 0 ? data.id : this.idGenerator.generate(),
        transactionDate: addMonthsToDate(data.transactionDate, index),
        referenceMonth: addMonthsToDate(data.referenceMonth, index),
        billMonth: data.billMonth && addMonthsToDate(data.billMonth, index),
        amountCents: -amount,
        items:
          index === 0
            ? items
            : items.map((item) => ({
                ...item,
                id: this.idGenerator.generate(),
                shares: item.shares.map((part) => ({ ...part, id: this.idGenerator.generate() })),
              })),
        installment: {
          number: index + 1,
          count,
          purchaseDate: data.transactionDate,
          groupId: data.id,
        },
      };
    });
  }

  public async update(
    id: Transaction['id'],
    body: UpdateTransactionBody,
    context: RequestContext,
  ): Promise<Transaction> {
    const current = await this.findVisibleRecord(id, context);
    this.assertNotTransfer(current);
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
    await this.propagateToInstallments(data, context);
    return this.getVisible(id, context);
  }

  public async archive(
    id: Transaction['id'],
    updatedAt: Transaction['updatedAt'],
    context: RequestContext,
  ): Promise<void> {
    const current = await this.findVisibleRecord(id, context);
    this.assertNotTransfer(current);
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

  public async exportCsv(query: ListTransactionsQuery, context: RequestContext): Promise<string> {
    const transactions: Transaction[] = [];
    for (let page = 1; ; page++) {
      const result = await this.list(
        { ...query, page, limit: TRANSACTIONS_PAGE_LIMIT_MAX },
        context,
      );
      transactions.push(...result.items);
      if (page >= result.totalPages) break;
    }
    const [accounts, categories, people] = await Promise.all([
      this.accountsService.list(),
      this.categoriesService.listTree(),
      this.peopleService.list(),
    ]);
    const subcategories = new Map(
      categories.flatMap((category) =>
        category.subcategories.map(
          (subcategory) =>
            [subcategory.id, { category: category.name, name: subcategory.name }] as const,
        ),
      ),
    );
    return transactionsCsv(transactions, {
      accountName: (id) => accounts.find((account) => account.id === id)?.nickname ?? '',
      subcategory: (id) => subcategories.get(id) ?? null,
      personName: (id) => people.find((person) => person.id === id)?.name ?? '',
    });
  }

  /** Transferências têm as duas pontas e rota própria (UC-14); aporte e resgate, Investimentos. */
  private assertNotTransfer(record: TransactionRecord): void {
    if (record.transaction.type === TransactionType.TRANSFER) {
      throw new ValidationFailedException([
        'type: transferências são editadas e excluídas pela rota de transferências',
      ]);
    }
    if (
      record.transaction.type === TransactionType.INVESTMENT_DEPOSIT ||
      record.transaction.type === TransactionType.INVESTMENT_WITHDRAWAL
    ) {
      throw new ValidationFailedException([
        'type: aporte e resgate são corrigidos e excluídos em Patrimônio › Investimentos',
      ]);
    }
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
    if (account.type === AccountType.INVESTMENT) {
      throw new ValidationFailedException([
        'accountId: a caixinha é lançada em Patrimônio › Investimentos (aporte, resgate ou retrato)',
      ]);
    }
    if (account.type === AccountType.FINANCING) {
      throw new ValidationFailedException([
        'accountId: a conta do financiamento é lançada em Patrimônio › Financiamento (a parcela é despesa da conta corrente)',
      ]);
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
      billMonth: this.billMonth(body, account),
      amountCents: this.signedAmount(body),
      description: body.description.trim(),
      items: this.toItems(body.items, current),
    };
  }

  /**
   * Cartão (UC-18): a fatura informada ou a da data da compra. A competência sai dela no banco,
   * pela escolha do dono do cartão (mês do vencimento ou o anterior).
   */
  private billMonth(body: CreateTransactionBody, account: Account): string | null {
    if (account.type !== AccountType.CREDIT_CARD) return null;
    if (body.billMonth) return body.billMonth;
    if (account.closingDay !== null && account.dueDay !== null) {
      return cardBillMonth(body.transactionDate, account.closingDay, account.dueDay);
    }
    return body.referenceMonth;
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
   * Compra parcelada (UC-18, UC-41): editar uma parcela vale para as outras da mesma compra.
   * Copia os itens e as partes na proporção do valor de cada parcela. Uma parcela que mudou ao
   * mesmo tempo (ou que um reembolso vinculado não deixa mudar) fica como está.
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
    for (const record of siblings) {
      const sibling = record.transaction;
      const data: TransactionData = {
        id: sibling.id,
        accountId: sibling.accountId,
        type: saved.type,
        transactionDate: sibling.transactionDate,
        referenceMonth: sibling.referenceMonth,
        billMonth: sibling.billMonth,
        amountCents: sibling.amountCents,
        description: sibling.description,
        // Na proporção do valor da parcela; o item na mesma posição e a parte da mesma pessoa
        // mantêm os ids dela.
        items: scaleItems(saved.items, Math.abs(sibling.amountCents)).map((item, index) => {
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
