import {
  CategoryKind,
  type Commitment,
  CommitmentAmountType,
  type CommitmentOccurrence,
  type CreateCommitmentBody,
  type DismissOccurrenceSuggestionBody,
  type OccurrenceSuggestion,
  OccurrenceStatus,
  type ReopenOccurrenceBody,
  type SettleOccurrenceBody,
  type SkipOccurrenceBody,
  type Transaction,
  TransactionType,
  type UpdateCommitmentBody,
  type UpdateOccurrenceBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { SubcategoryArchivedException } from '../../../categories/exceptions/subcategory-archived/subcategory-archived.exception.js';
import { ICategoriesService } from '../../../categories/services/i.categories.service.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { SuggestionNotAvailableException } from '../../../common/exceptions/domain/implementations/suggestion-not-available/suggestion-not-available.exception.js';
import { ITransactionsService } from '../../../transactions/services/i.transactions.service.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { CommitmentSubcategoryInvalidException } from '../../exceptions/commitment-subcategory-invalid/commitment-subcategory-invalid.exception.js';
import { OccurrenceTransactionInvalidException } from '../../exceptions/occurrence-transaction-invalid/occurrence-transaction-invalid.exception.js';
import {
  addDaysTo,
  addMonths,
  displayStatusOf,
  monthOf,
  todayInSaoPaulo,
} from '../../policies/months.js';
import {
  type CommitmentData,
  ICommitmentsRepository,
  type OccurrencePatch,
  type StoredOccurrence,
} from '../../repositories/i.commitments.repository.js';
import { type DailyPlanningResult, ICommitmentsService } from '../i.commitments.service.js';

/** Janela, em dias, em volta do vencimento para procurar o pagamento (UC-32). */
const CANDIDATE_WINDOW_DAYS = 15;

@Injectable()
export class CommitmentsService extends ICommitmentsService {
  private readonly repository: ICommitmentsRepository;
  private readonly categoriesService: ICategoriesService;
  private readonly accountsService: IAccountsService;
  private readonly usersService: IUsersService;
  private readonly transactionsService: ITransactionsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: ICommitmentsRepository,
    categoriesService: ICategoriesService,
    accountsService: IAccountsService,
    usersService: IUsersService,
    transactionsService: ITransactionsService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.categoriesService = categoriesService;
    this.accountsService = accountsService;
    this.usersService = usersService;
    this.transactionsService = transactionsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public list(_context: RequestContext): Promise<Commitment[]> {
    return this.repository.list();
  }

  public async create(body: CreateCommitmentBody, context: RequestContext): Promise<Commitment> {
    await this.validate(body, body.kind, null);
    const needsAmount = body.amountType !== CommitmentAmountType.MONTHLY_INPUT;
    if (needsAmount && body.amountCents === null) {
      throw new ValidationFailedException(['amountCents: informe o valor']);
    }
    const id = this.idGenerator.generate();
    await this.repository.create(
      id,
      { ...this.toData(body), kind: body.kind, startMonth: body.startMonth },
      needsAmount && body.amountCents !== null
        ? { id: this.idGenerator.generate(), amountCents: body.amountCents }
        : null,
      this.audit(context),
    );
    await this.ensureAround(context.userId);
    return this.get(id);
  }

  public async update(
    id: string,
    body: UpdateCommitmentBody,
    context: RequestContext,
  ): Promise<Commitment> {
    const current = await this.get(id);
    await this.validate(body, current.kind, current.subcategoryId);
    const needsAmount = body.amountType !== CommitmentAmountType.MONTHLY_INPUT;
    const errors: string[] = [];
    if (needsAmount && current.amounts.length === 0 && body.newAmount === null) {
      errors.push('newAmount: informe o valor');
    }
    if (body.newAmount && body.newAmount.validFrom < current.startMonth) {
      errors.push('newAmount: o valor não pode valer antes do mês de início');
    }
    if (errors.length > 0) throw new ValidationFailedException(errors);

    const audit = this.audit(context);
    const archived = body.archived ?? current.archived;
    const archivedAt =
      current.archived && !archived ? await this.repository.findArchivedAt(id) : null;
    const updated = await this.repository.update(
      id,
      { ...this.toData(body), archived },
      body.updatedAt,
      audit,
    );
    if (!updated) throw new ConcurrentModificationException();
    if (body.newAmount) {
      await this.repository.upsertAmount(this.idGenerator.generate(), id, body.newAmount, audit);
    }
    if (archived && !current.archived) {
      // As ocorrências passadas ficam como estão; as futuras ainda previstas são puladas.
      const nextMonth = addMonths(monthOf(this.today()), 1);
      await this.repository.skipExpectedFrom(id, nextMonth, audit);
    }
    if (archivedAt !== null) {
      // Desarquivar devolve o que o arquivamento pulou, do mês atual em diante. As puladas à mão
      // (ou alteradas depois) e as de meses que já passaram continuam puladas.
      await this.repository.restoreSkippedByArchive(id, archivedAt, monthOf(this.today()), audit);
    }
    await this.ensureAround(context.userId);
    return this.get(id);
  }

  public async listOccurrences(
    referenceMonth: string,
    context: RequestContext,
  ): Promise<CommitmentOccurrence[]> {
    await this.repository.ensureOccurrences(referenceMonth, referenceMonth, {
      at: this.clock.nowIso(),
      by: context.userId,
    });
    const stored = await this.repository.listOccurrences(referenceMonth);
    const today = this.today();
    return Promise.all(stored.map((item) => this.toOccurrence(item, today, context)));
  }

  public async updateOccurrence(
    id: string,
    body: UpdateOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    const current = await this.getOccurrence(id);
    const manual = body.expectedAmountCents !== null;
    await this.patch(
      current,
      {
        expectedAmountCents: body.expectedAmountCents,
        isAmountManual: manual,
        notes: body.notes?.trim() || null,
      },
      body.updatedAt,
      context,
    );
    if (!manual) {
      // Volta ao calculado: a geração recalcula o previsto do mês.
      await this.repository.ensureOccurrences(current.referenceMonth, current.referenceMonth, {
        at: this.clock.nowIso(),
        by: context.userId,
      });
    }
    return this.present(id, context);
  }

  public async settle(
    id: string,
    body: SettleOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    const current = await this.getOccurrence(id);
    this.assertExpected(current);
    // 404 se quem pede não vê a transação (mesmo caminho das leituras, UC-17).
    const transaction = await this.transactionsService.getVisible(body.transactionId, context);
    // Só despesa paga conta e só receita é entrada prevista (ajuste e transferência não servem).
    const expected =
      current.commitment.kind === CategoryKind.EXPENSE
        ? TransactionType.EXPENSE
        : TransactionType.INCOME;
    if (transaction.type !== expected) {
      throw new OccurrenceTransactionInvalidException();
    }
    await this.patch(
      current,
      { status: OccurrenceStatus.SETTLED, transactionId: body.transactionId },
      body.updatedAt,
      context,
    );
    return this.present(id, context);
  }

  public async skip(
    id: string,
    body: SkipOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    const current = await this.getOccurrence(id);
    this.assertExpected(current);
    await this.patch(
      current,
      { status: OccurrenceStatus.SKIPPED, notes: body.notes?.trim() || current.notes },
      body.updatedAt,
      context,
    );
    return this.present(id, context);
  }

  public async reopen(
    id: string,
    body: ReopenOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    const current = await this.getOccurrence(id);
    if (current.status === OccurrenceStatus.EXPECTED) {
      throw new ValidationFailedException(['status: a ocorrência já está prevista']);
    }
    await this.patch(
      current,
      {
        status: OccurrenceStatus.EXPECTED,
        transactionId: null,
        // O motivo de ter pulado deixa de valer.
        ...(current.status === OccurrenceStatus.SKIPPED && { notes: null }),
      },
      body.updatedAt,
      context,
    );
    return this.present(id, context);
  }

  public async candidates(id: string, context: RequestContext): Promise<Transaction[]> {
    const current = await this.getOccurrence(id);
    const direction = current.commitment.kind === CategoryKind.EXPENSE ? 'out' : 'in';
    const ids = await this.repository.candidateTransactionIds(
      direction,
      addDaysTo(current.dueDate, -CANDIDATE_WINDOW_DAYS),
      addDaysTo(current.dueDate, CANDIDATE_WINDOW_DAYS),
      current.referenceMonth,
    );
    const visible = await Promise.all(
      ids.map((candidate) => this.visibleOrNull(candidate, context)),
    );
    const distance = (date: string) => Math.abs(Date.parse(date) - Date.parse(current.dueDate));
    return visible
      .filter((transaction): transaction is Transaction => transaction !== null)
      .sort((a, b) => distance(a.transactionDate) - distance(b.transactionDate))
      .slice(0, 30);
  }

  public async listSuggestions(context: RequestContext): Promise<OccurrenceSuggestion[]> {
    // As contas do mês podem ainda não ter sido geradas (compromisso novo, job ainda não rodou).
    await this.ensureAround(context.userId);
    const refs = await this.repository.suggestions(context.userId);
    const today = this.today();
    const suggestions: OccurrenceSuggestion[] = [];
    for (const ref of refs) {
      const [stored, transaction] = await Promise.all([
        this.repository.findOccurrence(ref.occurrenceId),
        this.visibleOrNull(ref.transactionId, context),
      ]);
      if (!stored || !transaction) continue;
      suggestions.push({
        occurrence: await this.toOccurrence(stored, today, context),
        transaction,
      });
    }
    return suggestions;
  }

  public async dismissSuggestion(
    body: DismissOccurrenceSuggestionBody,
    context: RequestContext,
  ): Promise<void> {
    // Só o que é uma sugestão atual de quem pede (é o que garante que ela vê a transação).
    const current = await this.repository.suggestions(context.userId);
    if (
      !current.some(
        (ref) => ref.occurrenceId === body.occurrenceId && ref.transactionId === body.transactionId,
      )
    ) {
      throw new SuggestionNotAvailableException();
    }
    await this.repository.dismissSuggestion(
      this.idGenerator.generate(),
      body.occurrenceId,
      body.transactionId,
      this.audit(context),
    );
  }

  public async runDailyPlanning(): Promise<DailyPlanningResult> {
    const month = monthOf(this.today());
    const occurrencesCreated = await this.repository.ensureOccurrences(month, addMonths(month, 1), {
      at: this.clock.nowIso(),
      by: null,
    });
    return { occurrencesCreated };
  }

  /** Subcategoria (tipo certo, não privada, ativa), responsável e conta habitual. */
  private async validate(
    body: CommitmentData,
    kind: CategoryKind,
    currentSubcategoryId: string | null,
  ): Promise<void> {
    const [info] = await this.categoriesService.findSubcategoryInfo([body.subcategoryId]);
    if (!info) throw new EntityNotFoundException('a subcategoria');
    if (info.kind !== kind || info.subcategory.isPrivate) {
      throw new CommitmentSubcategoryInvalidException();
    }
    if (!info.isActive && body.subcategoryId !== currentSubcategoryId) {
      throw new SubcategoryArchivedException();
    }
    if (body.payerId && !(await this.usersService.findActiveById(body.payerId))) {
      throw new EntityNotFoundException('o responsável');
    }
    if (body.defaultAccountId) await this.accountsService.getById(body.defaultAccountId);
  }

  private assertExpected(occurrence: StoredOccurrence): void {
    if (occurrence.status !== OccurrenceStatus.EXPECTED) {
      throw new ValidationFailedException(['status: a ocorrência não está mais prevista']);
    }
  }

  private async patch(
    current: StoredOccurrence,
    patch: OccurrencePatch,
    expectedUpdatedAt: string,
    context: RequestContext,
  ): Promise<void> {
    const updated = await this.repository.updateOccurrence(
      current.id,
      patch,
      expectedUpdatedAt,
      this.audit(context),
    );
    if (!updated) throw new ConcurrentModificationException();
  }

  /** Ocorrências do mês atual e do seguinte, logo após mexer num compromisso. */
  private async ensureAround(userId: string): Promise<void> {
    const month = monthOf(this.today());
    await this.repository.ensureOccurrences(month, addMonths(month, 1), {
      at: this.clock.nowIso(),
      by: userId,
    });
  }

  private async get(id: string): Promise<Commitment> {
    const commitment = await this.repository.findById(id);
    if (!commitment) throw new EntityNotFoundException('o compromisso');
    return commitment;
  }

  private async getOccurrence(id: string): Promise<StoredOccurrence> {
    const occurrence = await this.repository.findOccurrence(id);
    if (!occurrence) throw new EntityNotFoundException('a ocorrência');
    return occurrence;
  }

  private async present(id: string, context: RequestContext): Promise<CommitmentOccurrence> {
    return this.toOccurrence(await this.getOccurrence(id), this.today(), context);
  }

  private async toOccurrence(
    item: StoredOccurrence,
    today: string,
    context: RequestContext,
  ): Promise<CommitmentOccurrence> {
    return {
      id: item.id,
      commitmentId: item.commitmentId,
      name: item.commitment.name,
      kind: item.commitment.kind,
      subcategoryId: item.commitment.subcategoryId,
      amountType: item.commitment.amountType,
      payerId: item.commitment.payerId,
      isEssential: item.commitment.isEssential,
      referenceMonth: item.referenceMonth,
      dueDate: item.dueDate,
      expectedAmountCents: item.expectedAmountCents,
      isAmountManual: item.isAmountManual,
      status: item.status,
      displayStatus: displayStatusOf(item.status, item.dueDate, today),
      notes: item.notes,
      transaction: item.transactionId
        ? await this.visibleOrNull(item.transactionId, context)
        : null,
      updatedAt: item.updatedAt,
    };
  }

  private async visibleOrNull(id: string, context: RequestContext): Promise<Transaction | null> {
    try {
      return await this.transactionsService.getVisible(id, context);
    } catch (error) {
      if (error instanceof EntityNotFoundException) return null;
      throw error;
    }
  }

  private toData(body: CommitmentData): CommitmentData {
    return {
      name: body.name.trim(),
      subcategoryId: body.subcategoryId,
      dueDay: body.dueDay,
      amountType: body.amountType,
      payerId: body.payerId,
      defaultAccountId: body.defaultAccountId,
      paymentMethod: body.paymentMethod,
      isEssential: body.isEssential,
      reminderDaysBefore: body.reminderDaysBefore,
    };
  }

  private today(): string {
    return todayInSaoPaulo(this.clock.now());
  }

  private audit(context: RequestContext): AuditStamp {
    return { at: this.clock.nowIso(), by: context.userId };
  }
}
