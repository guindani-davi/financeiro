import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CategoryKind,
  type Commitment,
  CommitmentAmountType,
  type CreateCommitmentBody,
  DomainExceptionCode,
  PaymentMethod,
  ReferenceMonth,
} from '@financeiro/shared';
import { LucideChevronLeft } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { AMOUNT_TYPE_LABELS, PAYMENT_METHOD_LABELS } from '../../planning-labels';
import { CommitmentsStore } from '../../state/commitments.store';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { groupByCategory } from '../../../../ui/category-groups/category-groups';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

/** `AAAA-MM` do `<input type="month">` ↔ `AAAA-MM-01`. */
const toMonthInput = (isoDate: string) => isoDate.slice(0, 7);
const fromMonthInput = (value: string) => (value ? `${value}-01` : '');

/** Novo compromisso (rota `new`) e edição (`:commitmentId`) (UC-30). */
@Component({
  selector: 'app-commitment-form',
  imports: [LucideChevronLeft, RouterLink, MoneyInput, MoneyPipe],
  templateUrl: './commitment-form.html',
})
export class CommitmentForm {
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  protected readonly store = inject(CommitmentsStore);
  protected readonly accountGroups = computed(() =>
    groupAccountsByOwner(this.store.accounts(), this.store.users()),
  );
  protected readonly Kind = CategoryKind;
  protected readonly amountTypes = Object.values(CommitmentAmountType);
  protected readonly amountTypeLabels = AMOUNT_TYPE_LABELS;
  protected readonly paymentMethods = Object.values(PaymentMethod);
  protected readonly paymentMethodLabels = PAYMENT_METHOD_LABELS;
  protected readonly toMonthInput = toMonthInput;

  public readonly commitmentId = input<string>();

  private readonly thisMonth = ReferenceMonth.fromInstant(new Date()).toIsoDate();

  protected readonly name = signal('');
  protected readonly kind = signal<CategoryKind>(CategoryKind.EXPENSE);
  protected readonly subcategoryId = signal('');
  protected readonly dueDay = signal(10);
  protected readonly amountType = signal<CommitmentAmountType>(CommitmentAmountType.FIXED);
  protected readonly amountCents = signal<number | null>(null);
  protected readonly newAmountFrom = signal(this.thisMonth);
  protected readonly payerId = signal('');
  protected readonly defaultAccountId = signal('');
  protected readonly paymentMethod = signal('');
  protected readonly isEssential = signal(true);
  protected readonly reminderDaysBefore = signal(3);
  protected readonly startMonth = signal(this.thisMonth);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private loadedId: string | null = null;

  protected readonly current = computed<Commitment | undefined>(() => {
    const id = this.commitmentId();
    return id ? this.store.commitment(id) : undefined;
  });
  protected readonly isEdit = computed(() => this.commitmentId() !== undefined);
  protected readonly takesAmount = computed(
    () => this.amountType() !== CommitmentAmountType.MONTHLY_INPUT,
  );
  protected readonly subcategoryOptions = computed(() =>
    this.store.subcategories().filter((choice) => choice.kind === this.kind()),
  );
  protected readonly subcategoryGroups = computed(() => groupByCategory(this.subcategoryOptions()));

  public constructor() {
    effect(() => {
      const commitment = this.current();
      if (!commitment || this.loadedId === commitment.id) return;
      untracked(() => {
        this.loadedId = commitment.id;
        this.name.set(commitment.name);
        this.kind.set(commitment.kind);
        this.subcategoryId.set(commitment.subcategoryId);
        this.dueDay.set(commitment.dueDay);
        this.amountType.set(commitment.amountType);
        this.amountCents.set(null);
        this.payerId.set(commitment.payerId ?? '');
        this.defaultAccountId.set(commitment.defaultAccountId ?? '');
        this.paymentMethod.set(commitment.paymentMethod ?? '');
        this.isEssential.set(commitment.isEssential);
        this.reminderDaysBefore.set(commitment.reminderDaysBefore);
        this.startMonth.set(commitment.startMonth);
        const last = commitment.amounts.at(-1)?.validFrom ?? commitment.startMonth;
        this.newAmountFrom.set(last > this.thisMonth ? last : this.thisMonth);
      });
    });
  }

  protected setKind(value: string): void {
    this.kind.set(value as CategoryKind);
    this.subcategoryId.set('');
  }

  /** A subcategoria sugere se é essencial (dá para trocar). */
  protected setSubcategory(id: string): void {
    this.subcategoryId.set(id);
    const choice = this.store.subcategories().find((item) => item.subcategory.id === id);
    if (choice && !this.isEdit()) this.isEssential.set(choice.subcategory.isEssential);
  }

  protected setStartMonth(value: string): void {
    this.startMonth.set(fromMonthInput(value));
  }

  protected setNewAmountFrom(value: string): void {
    this.newAmountFrom.set(fromMonthInput(value));
  }

  protected save(): Promise<void> {
    const fields = {
      name: this.name().trim(),
      subcategoryId: this.subcategoryId(),
      dueDay: Number(this.dueDay()),
      amountType: this.amountType(),
      payerId: this.payerId() || null,
      defaultAccountId: this.defaultAccountId() || null,
      paymentMethod: (this.paymentMethod() || null) as PaymentMethod | null,
      isEssential: this.isEssential(),
      reminderDaysBefore: Number(this.reminderDaysBefore()) || 0,
    };
    if (!fields.name) return this.fail('Dê um nome ao compromisso.');
    if (!fields.subcategoryId) return this.fail('Escolha a subcategoria.');
    if (!(fields.dueDay >= 1 && fields.dueDay <= 31)) {
      return this.fail('O dia de vencimento vai de 1 a 31.');
    }
    if (!this.isEdit() && this.takesAmount() && this.amountCents() === null) {
      return this.fail('Informe o valor.');
    }

    return this.run(async () => {
      const current = this.current();
      if (current) {
        const cents = this.takesAmount() ? this.amountCents() : null;
        await this.store.updateCommitment(current.id, {
          ...fields,
          newAmount:
            cents === null ? null : { validFrom: this.newAmountFrom(), amountCents: cents },
          updatedAt: current.updatedAt,
        });
      } else {
        const body: CreateCommitmentBody = {
          ...fields,
          kind: this.kind(),
          startMonth: this.startMonth(),
          amountCents: this.takesAmount() ? this.amountCents() : null,
        };
        await this.store.createCommitment(body);
      }
      await this.router.navigateByUrl('/planning/commitments');
    });
  }

  protected async setArchived(archived: boolean): Promise<void> {
    const current = this.current();
    if (!current) return Promise.resolve();
    if (
      archived &&
      !(await this.confirm.ask(
        `Arquivar "${current.name}"? Os próximos meses deixam de ter esta conta.`,
        'Arquivar',
      ))
    ) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await this.store.updateCommitment(current.id, {
        name: current.name,
        subcategoryId: current.subcategoryId,
        dueDay: current.dueDay,
        amountType: current.amountType,
        payerId: current.payerId,
        defaultAccountId: current.defaultAccountId,
        paymentMethod: current.paymentMethod,
        isEssential: current.isEssential,
        reminderDaysBefore: current.reminderDaysBefore,
        newAmount: null,
        archived,
        updatedAt: current.updatedAt,
      });
      await this.router.navigateByUrl('/planning/commitments');
    });
  }

  private fail(message: string): Promise<void> {
    this.error.set(message);
    return Promise.resolve();
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        this.loadedId = null;
        this.store.refresh();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
