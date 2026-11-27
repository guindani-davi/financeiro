import {
  type ApplyRulesResponse,
  CategoryKind,
  type CreateRuleBody,
  type Rule,
  TransactionType,
  type UpdateRuleBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { SubcategoryArchivedException } from '../../../categories/exceptions/subcategory-archived/subcategory-archived.exception.js';
import type { SubcategoryInfo } from '../../../categories/repositories/i.categories.repository.js';
import { ICategoriesService } from '../../../categories/services/i.categories.service.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { SubcategoryKindMismatchException } from '../../../transactions/exceptions/subcategory-kind-mismatch/subcategory-kind-mismatch.exception.js';
import { type EngineRule, firstOutcome } from '../../engine/rules.engine.js';
import {
  IRulesRepository,
  type RuleData,
  type StoredRule,
} from '../../repositories/i.rules.repository.js';
import { IRulesService } from '../i.rules.service.js';

@Injectable()
export class RulesService extends IRulesService {
  private readonly repository: IRulesRepository;
  private readonly categoriesService: ICategoriesService;
  private readonly accountsService: IAccountsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IRulesRepository,
    categoriesService: ICategoriesService,
    accountsService: IAccountsService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.categoriesService = categoriesService;
    this.accountsService = accountsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async list(context: RequestContext): Promise<Rule[]> {
    const stored = await this.repository.list();
    const infos = await this.subcategoryInfos(stored);
    return stored
      .map((item) => this.toRule(item, infos))
      .filter((rule) => this.isVisible(rule, context));
  }

  public async create(input: CreateRuleBody, context: RequestContext): Promise<Rule> {
    const body = this.normalize(input);
    const info = await this.validate(body, null, null);
    const created = await this.repository.create(
      this.idGenerator.generate(),
      this.toData(body, context.userId),
      this.audit(context),
    );
    return this.toRule(created, info ? [info] : []);
  }

  public async update(id: string, input: UpdateRuleBody, context: RequestContext): Promise<Rule> {
    const body = this.normalize(input);
    const current = await this.findVisible(id, context);
    const info = await this.validate(
      body,
      current.rule.actions.subcategoryId,
      current.rule.actions.commitmentId,
    );
    // Quem aponta a regra para a mesada passa a ser o dono dela (e só ele a vê).
    const ownerId = info?.subcategory.isPrivate ? context.userId : current.rule.ownerId;
    const updated = await this.repository.update(
      id,
      { ...this.toData(body, ownerId), archived: body.archived ?? false },
      body.updatedAt,
      this.audit(context),
    );
    if (!updated) {
      throw new ConcurrentModificationException();
    }
    return this.toRule(updated, info ? [info] : []);
  }

  public async applyToInbox(context: RequestContext): Promise<ApplyRulesResponse> {
    const [rules, candidates] = await Promise.all([
      this.engineRules(),
      this.repository.inboxCandidates(context.userId),
    ]);
    let classified = 0;
    let reviewed = 0;
    for (const candidate of candidates) {
      const outcome = firstOutcome(rules, candidate);
      if (!outcome) continue;
      const items = outcome.subcategoryId
        ? [
            {
              id: this.idGenerator.generate(),
              subcategory_id: outcome.subcategoryId,
              amount_cents: Math.abs(candidate.amountCents),
            },
          ]
        : [];
      if (outcome.type === candidate.type && items.length === 0 && !outcome.reviewed) {
        continue; // a regra não muda nada nesta
      }
      const applied = await this.repository.classify(
        candidate.id,
        outcome.type,
        items,
        outcome.reviewed,
        candidate.updatedAt,
        this.audit(context),
      );
      if (applied) {
        classified += 1;
        if (outcome.reviewed) reviewed += 1;
      }
    }
    return { classified, reviewed };
  }

  public async engineRules(): Promise<EngineRule[]> {
    const stored = (await this.repository.list()).filter((item) => item.rule.isActive);
    const commitmentIds = [
      ...new Set(stored.flatMap((item) => item.rule.actions.commitmentId ?? [])),
    ];
    const commitments =
      commitmentIds.length > 0 ? await this.repository.findCommitments(commitmentIds) : [];
    // Sem subcategoria na ação, vale a do compromisso.
    const effectiveSubcategory = (item: StoredRule) =>
      item.rule.actions.subcategoryId ??
      commitments.find((c) => c.id === item.rule.actions.commitmentId)?.subcategoryId ??
      null;
    const ids = [...new Set(stored.flatMap((item) => effectiveSubcategory(item) ?? []))];
    const infos = ids.length > 0 ? await this.categoriesService.findSubcategoryInfo(ids) : [];
    return stored.flatMap((item) => {
      const commitmentId = item.rule.actions.commitmentId;
      const commitment = commitments.find((candidate) => candidate.id === commitmentId);
      // Compromisso arquivado: a regra fica parada até alguém corrigir.
      if (commitmentId && (!commitment || !commitment.isActive)) return [];
      const subcategoryId = effectiveSubcategory(item);
      const info = infos.find((candidate) => candidate.subcategory.id === subcategoryId);
      // Subcategoria arquivada: a regra fica parada até alguém corrigir.
      if (subcategoryId && (!info || !info.isActive)) return [];
      return [
        {
          id: item.rule.id,
          ownerId: item.rule.ownerId,
          priority: item.rule.priority,
          conditions: item.rule.conditions,
          actions: item.rule.actions,
          subcategory: info
            ? { id: info.subcategory.id, kind: info.kind, isPrivate: info.subcategory.isPrivate }
            : null,
          commitment: commitment
            ? {
                id: commitment.id,
                type:
                  commitment.kind === CategoryKind.EXPENSE
                    ? TransactionType.EXPENSE
                    : TransactionType.INCOME,
              }
            : null,
        },
      ];
    });
  }

  private async findVisible(id: string, context: RequestContext): Promise<StoredRule> {
    const stored = await this.repository.findById(id);
    if (!stored || stored.archivedAt !== null) {
      throw new EntityNotFoundException('a regra');
    }
    const infos = await this.subcategoryInfos([stored]);
    if (!this.isVisible(this.toRule(stored, infos), context)) {
      throw new EntityNotFoundException('a regra');
    }
    return stored;
  }

  /** Regras de negócio (UC-24). Devolve a subcategoria da ação, quando há. */
  private async validate(
    body: CreateRuleBody,
    currentSubcategoryId: string | null,
    currentCommitmentId: string | null,
  ): Promise<SubcategoryInfo | null> {
    const c = body.conditions;
    const hasCondition = [
      c.accountId,
      c.descriptionContains?.trim() || null,
      c.providerCategory?.trim() || null,
      c.counterpartyDocument?.trim() || null,
      c.direction,
      c.minAmountCents,
      c.maxAmountCents,
    ].some((value) => value !== null && value !== undefined);
    const errors: string[] = [];
    if (!hasCondition) errors.push('conditions: preencha ao menos uma condição');
    if (
      body.actions.type === null &&
      body.actions.subcategoryId === null &&
      body.actions.commitmentId === null
    ) {
      errors.push('actions: escolha o tipo, a subcategoria ou o compromisso');
    }
    if (
      c.minAmountCents !== null &&
      c.maxAmountCents !== null &&
      c.minAmountCents > c.maxAmountCents
    ) {
      errors.push('conditions: o valor mínimo passa do máximo');
    }
    if (errors.length > 0) throw new ValidationFailedException(errors);

    if (c.accountId) await this.accountsService.getById(c.accountId);
    await this.validateCommitment(body, currentCommitmentId);

    const subcategoryId = body.actions.subcategoryId;
    if (!subcategoryId) return null;
    const [info] = await this.categoriesService.findSubcategoryInfo([subcategoryId]);
    if (!info) throw new EntityNotFoundException('a subcategoria');
    if (!info.isActive && subcategoryId !== currentSubcategoryId) {
      throw new SubcategoryArchivedException();
    }
    const type = body.actions.type;
    if (
      type !== null &&
      (type !== TransactionType.EXPENSE && type !== TransactionType.INCOME
        ? true
        : info.kind.toString() !== type.toString())
    ) {
      throw new SubcategoryKindMismatchException();
    }
    return info;
  }

  /** "Ligar ao compromisso": ativo e com tipo e subcategoria do mesmo lado (UC-32). */
  private async validateCommitment(
    body: CreateRuleBody,
    currentCommitmentId: string | null,
  ): Promise<void> {
    const commitmentId = body.actions.commitmentId;
    if (!commitmentId) return;
    const [commitment] = await this.repository.findCommitments([commitmentId]);
    if (!commitment) throw new EntityNotFoundException('o compromisso');
    const errors: string[] = [];
    if (!commitment.isActive && commitmentId !== currentCommitmentId) {
      errors.push('actions: o compromisso está arquivado');
    }
    const type = body.actions.type;
    if (type !== null && type.toString() !== commitment.kind.toString()) {
      errors.push('actions: o tipo não combina com o compromisso');
    }
    if (body.actions.subcategoryId) {
      const [info] = await this.categoriesService.findSubcategoryInfo([body.actions.subcategoryId]);
      if (info && info.kind !== commitment.kind) {
        errors.push('actions: a subcategoria não combina com o compromisso');
      }
    }
    if (errors.length > 0) throw new ValidationFailedException(errors);
  }

  /** Clientes antigos não mandam `commitmentId`: ausente = sem compromisso. */
  private normalize<T extends CreateRuleBody>(body: T): T {
    return {
      ...body,
      actions: { ...body.actions, commitmentId: body.actions.commitmentId ?? null },
    };
  }

  private isVisible(rule: Rule, context: RequestContext): boolean {
    return !rule.isPrivate || rule.ownerId === context.userId;
  }

  private async subcategoryInfos(stored: readonly StoredRule[]): Promise<SubcategoryInfo[]> {
    const ids = [
      ...new Set(
        stored.flatMap((item) =>
          item.rule.actions.subcategoryId ? [item.rule.actions.subcategoryId] : [],
        ),
      ),
    ];
    return ids.length > 0 ? this.categoriesService.findSubcategoryInfo(ids) : [];
  }

  private toRule(stored: StoredRule, infos: readonly SubcategoryInfo[]): Rule {
    const info = infos.find(
      (candidate) => candidate.subcategory.id === stored.rule.actions.subcategoryId,
    );
    return { ...stored.rule, isPrivate: info?.subcategory.isPrivate ?? false };
  }

  private toData(body: CreateRuleBody, ownerId: string): RuleData {
    const text = (value: string | null) => value?.trim() || null;
    return {
      ownerId,
      name: body.name.trim(),
      priority: body.priority,
      isActive: body.isActive,
      conditions: {
        accountId: body.conditions.accountId,
        descriptionContains: text(body.conditions.descriptionContains),
        providerCategory: text(body.conditions.providerCategory),
        counterpartyDocument: text(body.conditions.counterpartyDocument),
        direction: body.conditions.direction,
        minAmountCents: body.conditions.minAmountCents,
        maxAmountCents: body.conditions.maxAmountCents,
      },
      actions: body.actions,
    };
  }

  private audit(context: RequestContext) {
    return { at: this.clock.nowIso(), by: context.userId };
  }
}
