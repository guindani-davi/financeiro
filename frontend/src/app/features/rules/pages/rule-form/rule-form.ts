import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CategoryKind,
  type CreateRuleBody,
  DomainExceptionCode,
  REVIEW_TRANSACTION_TYPES,
  type ReviewTransactionType,
  RuleDirection,
  TransactionType,
} from '@financeiro/shared';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { TRANSACTION_TYPE_LABELS } from '../../../transactions/transaction-labels';
import { RulesStore } from '../../state/rules.store';

/**
 * Nova regra (rota `new`) e edição (`:ruleId`). Na criação, os parâmetros da URL preenchem o
 * formulário ("Criar regra a partir desta transação").
 */
@Component({
  selector: 'app-rule-form',
  imports: [RouterLink, MoneyInput],
  templateUrl: './rule-form.html',
})
export class RuleForm {
  private readonly router = inject(Router);
  protected readonly store = inject(RulesStore);
  protected readonly typeLabels = TRANSACTION_TYPE_LABELS;
  protected readonly types = REVIEW_TRANSACTION_TYPES;
  protected readonly Direction = RuleDirection;

  public readonly ruleId = input<string>();
  // Preenchimento a partir de uma transação (query string).
  public readonly description = input<string>();
  public readonly providerCategory = input<string>();
  public readonly document = input<string>();
  public readonly accountId = input<string>();
  public readonly direction = input<string>();
  public readonly type = input<string>();
  public readonly subcategoryId = input<string>();

  protected readonly name = signal('');
  protected readonly priority = signal(100);
  protected readonly isActive = signal(true);
  protected readonly conditionAccount = signal('');
  protected readonly conditionText = signal('');
  protected readonly conditionCategory = signal('');
  protected readonly conditionDocument = signal('');
  protected readonly conditionDirection = signal('');
  protected readonly minAmount = signal<number | null>(null);
  protected readonly maxAmount = signal<number | null>(null);
  protected readonly actionType = signal<ReviewTransactionType | ''>('');
  protected readonly actionSubcategory = signal('');
  protected readonly markReviewed = signal(true);
  protected readonly actionCommitment = signal('');

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private loadedId: string | null = null;

  protected readonly isEdit = computed(() => this.ruleId() !== undefined);

  /** Subcategorias que servem ao tipo escolhido (sem tipo: despesa e receita). */
  protected readonly subcategoryOptions = computed(() => {
    const type = this.actionType();
    if (type !== '' && type !== TransactionType.EXPENSE && type !== TransactionType.INCOME) {
      return [];
    }
    return this.store
      .subcategories()
      .filter(
        (choice) =>
          type === '' ||
          (type === TransactionType.EXPENSE
            ? choice.kind === CategoryKind.EXPENSE
            : choice.kind === CategoryKind.INCOME),
      );
  });

  protected readonly takesSubcategory = computed(() => {
    const type = this.actionType();
    return type === '' || type === TransactionType.EXPENSE || type === TransactionType.INCOME;
  });

  public constructor() {
    // Edição: carrega a regra quando a lista chegar.
    effect(() => {
      const id = this.ruleId();
      const rule = id ? this.store.rule(id) : undefined;
      if (!rule || this.loadedId === rule.id) return;
      untracked(() => {
        this.loadedId = rule.id;
        const c = rule.conditions;
        this.name.set(rule.name);
        this.priority.set(rule.priority);
        this.isActive.set(rule.isActive);
        this.conditionAccount.set(c.accountId ?? '');
        this.conditionText.set(c.descriptionContains ?? '');
        this.conditionCategory.set(c.providerCategory ?? '');
        this.conditionDocument.set(c.counterpartyDocument ?? '');
        this.conditionDirection.set(c.direction ?? '');
        this.minAmount.set(c.minAmountCents);
        this.maxAmount.set(c.maxAmountCents);
        this.actionType.set(rule.actions.type ?? '');
        this.actionSubcategory.set(rule.actions.subcategoryId ?? '');
        this.markReviewed.set(rule.actions.markReviewed);
        this.actionCommitment.set(rule.actions.commitmentId ?? '');
      });
    });

    // Criação a partir de uma transação.
    effect(() => {
      if (this.ruleId() !== undefined) return;
      const description = this.description();
      const type = this.type();
      untracked(() => {
        if (description) {
          this.conditionText.set(description);
          this.name.set(description.slice(0, 80));
        }
        this.conditionCategory.set(this.providerCategory() ?? '');
        this.conditionDocument.set(this.document() ?? '');
        this.conditionAccount.set(this.accountId() ?? '');
        const direction = this.direction();
        if (direction === RuleDirection.IN || direction === RuleDirection.OUT) {
          this.conditionDirection.set(direction);
        }
        if (type && (REVIEW_TRANSACTION_TYPES as readonly string[]).includes(type)) {
          this.actionType.set(type as ReviewTransactionType);
        }
        this.actionSubcategory.set(this.subcategoryId() ?? '');
      });
    });
  }

  protected setActionType(value: string): void {
    this.actionType.set(value as ReviewTransactionType | '');
    if (
      !this.subcategoryOptions().some(
        (choice) => choice.subcategory.id === this.actionSubcategory(),
      )
    ) {
      this.actionSubcategory.set('');
    }
  }

  protected async save(): Promise<void> {
    const body: CreateRuleBody = {
      name: this.name().trim(),
      priority: Number(this.priority()) || 0,
      isActive: this.isActive(),
      conditions: {
        accountId: this.conditionAccount() || null,
        descriptionContains: this.conditionText().trim() || null,
        providerCategory: this.conditionCategory().trim() || null,
        counterpartyDocument: this.conditionDocument().trim() || null,
        direction: (this.conditionDirection() || null) as RuleDirection | null,
        minAmountCents: this.minAmount(),
        maxAmountCents: this.maxAmount(),
      },
      actions: {
        type: this.actionType() || null,
        subcategoryId: (this.takesSubcategory() && this.actionSubcategory()) || null,
        markReviewed: this.markReviewed(),
        commitmentId: this.actionCommitment() || null,
      },
    };
    if (!body.name) {
      this.error.set('Dê um nome à regra.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.ruleId();
      const current = id ? this.store.rule(id) : undefined;
      if (id && current) {
        await this.store.update(id, { ...body, updatedAt: current.updatedAt });
      } else {
        await this.store.create(body);
      }
      await this.router.navigateByUrl('/settings/rules');
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        this.loadedId = null;
        this.store.reload();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
