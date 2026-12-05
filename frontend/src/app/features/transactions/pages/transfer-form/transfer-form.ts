import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { AccountType, DomainExceptionCode, HistoryKind, type Transfer } from '@financeiro/shared';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { FieldError } from '../../../../ui/field-error/field-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { LucideArrowLeftRight, LucideChevronLeft } from '@lucide/angular';
import {
  createTransferForm,
  emptyTransferForm,
  type TransferFormModel,
  transferFormToBody,
  transferToForm,
} from '../../forms/transfer.form';
import { TransactionsStore } from '../../state/transactions.store';
import { RecordHistory } from '../../../history/record-history';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

function todayInSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/**
 * Transferência entre contas (UC-14): uma saída e uma entrada, gravadas juntas.
 * Qualquer um dos dois registra, edita ou exclui, inclusive entre contas de donos diferentes.
 */
@Component({
  selector: 'app-transfer-form',
  imports: [
    LucideArrowLeftRight,
    LucideChevronLeft,
    RecordHistory,
    FormField,
    FormRoot,
    RouterLink,
    FieldError,
    MoneyInput,
  ],
  templateUrl: './transfer-form.html',
})
export class TransferForm {
  private readonly confirm = inject(ConfirmService);
  protected readonly HistoryKind = HistoryKind;
  private readonly router = inject(Router);
  protected readonly store = inject(TransactionsStore);

  /** Parâmetro da rota; ausente na transferência nova. */
  public readonly transferId = input<string>();

  protected readonly original = signal<Transfer | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** Mês preenchido sozinho; se a pessoa trocar, deixa de acompanhar a data. */
  private autoMonth: string | null;

  protected readonly model = signal<TransferFormModel>(emptyTransferForm(todayInSaoPaulo()));
  protected readonly transferForm = createTransferForm(this.model, () => this.save());

  protected readonly isEdit = computed(() => this.transferId() !== undefined);

  /** Contas ativas de qualquer dono e, na edição, as que já eram usadas. */
  protected readonly accountOptions = computed(() => {
    const original = this.original();
    const used = new Set([original?.fromAccountId, original?.toAccountId]);
    // A caixinha (aporte e resgate) e o financiamento (amortização extra) têm telas próprias.
    return this.store
      .accounts()
      .filter(
        (account) =>
          (account.isActive() &&
            account.type !== AccountType.INVESTMENT &&
            account.type !== AccountType.FINANCING) ||
          used.has(account.id),
      );
  });

  /**
   * Aporte, resgate ou amortização extra: nasce e se corrige na tela da caixinha ou do
   * financiamento, que também acertam o saldo de lá. Aqui só mostramos o caminho.
   */
  protected readonly managedBy = computed<
    { kind: 'investment'; accountId: string } | { kind: 'financing' } | null
  >(() => {
    const original = this.original();
    if (!original) return null;
    const accounts = [original.fromAccountId, original.toAccountId].map((id) =>
      this.store.account(id),
    );
    const box = accounts.find((account) => account?.type === AccountType.INVESTMENT);
    if (box) return { kind: 'investment', accountId: box.id };
    if (accounts.some((account) => account?.type === AccountType.FINANCING)) {
      return { kind: 'financing' };
    }
    return null;
  });

  protected readonly accountGroups = computed(() =>
    groupAccountsByOwner(this.accountOptions(), this.store.users()),
  );

  public constructor() {
    this.autoMonth = this.model().referenceMonth;

    effect(() => {
      const id = this.transferId();
      if (id) untracked(() => void this.load(id));
    });

    effect(() => {
      const date = this.model().transactionDate;
      untracked(() => {
        const month = date.slice(0, 7);
        if (
          date.length === 10 &&
          this.autoMonth !== null &&
          this.model().referenceMonth === this.autoMonth &&
          month !== this.autoMonth
        ) {
          this.autoMonth = month;
          this.model.update((model) => ({ ...model, referenceMonth: month }));
        }
      });
    });
  }

  protected swapAccounts(): void {
    this.model.update((model) => ({
      ...model,
      fromAccountId: model.toAccountId,
      toAccountId: model.fromAccountId,
    }));
  }

  protected async archive(): Promise<void> {
    const original = this.original();
    if (
      !original ||
      !(await this.confirm.ask('Excluir esta transferência (as duas pontas)?', 'Excluir'))
    )
      return;
    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.store.archiveTransfer(original);
      await this.router.navigateByUrl('/transactions');
    } catch (error) {
      this.handleError(error);
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    try {
      const transfer = await this.store.getTransfer(id);
      this.original.set(transfer);
      this.autoMonth = null;
      this.model.set(transferToForm(transfer));
    } catch (error) {
      this.loadError.set(errorMessageOf(error));
    }
  }

  private async save(): Promise<undefined> {
    this.serverError.set(null);
    const body = transferFormToBody(this.model());
    try {
      const original = this.original();
      if (original) {
        await this.store.updateTransfer(original.id, { ...body, updatedAt: original.updatedAt });
      } else {
        await this.store.createTransfer(body);
      }
      await this.router.navigateByUrl('/transactions');
    } catch (error) {
      this.handleError(error);
    }
    return undefined;
  }

  private handleError(error: unknown): void {
    this.serverError.set(errorMessageOf(error));
    const id = this.transferId();
    if (id && error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
      void this.load(id);
    }
  }
}
