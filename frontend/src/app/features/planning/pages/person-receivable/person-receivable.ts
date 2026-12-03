import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  DomainExceptionCode,
  type OpenShare,
  type PersonReceivableDetail,
  ReferenceMonth,
  type RefundWriteOff,
} from '@financeiro/shared';
import { LucideChevronLeft } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { ReceivablesStore } from '../../state/receivables.store';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { groupByCategory } from '../../../../ui/category-groups/category-groups';

/** Baixa em edição numa parte. */
interface WriteOffDraft {
  readonly splitShareId: string;
  amountCents: number | null;
  subcategoryId: string;
  /** `AAAA-MM`. */
  month: string;
  reason: string;
}

const DATE = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Uma pessoa em A receber: partes em aberto, baixas, reembolsos e o crédito (UC-43, UC-44). */
@Component({
  selector: 'app-person-receivable',
  imports: [LucideChevronLeft, RouterLink, MoneyPipe, MoneyInput],
  templateUrl: './person-receivable.html',
})
export class PersonReceivablePage {
  private readonly confirm = inject(ConfirmService);
  protected readonly store = inject(ReceivablesStore);
  /** Subcategorias da baixa, agrupadas pela categoria. */
  protected readonly expenseGroups = computed(() => groupByCategory(this.store.expenseOptions()));

  /** Parâmetro da rota. */
  public readonly personId = input.required<string>();

  protected readonly detail = signal<PersonReceivableDetail | null>(null);
  protected readonly draft = signal<WriteOffDraft | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly receivable = computed(() => this.detail()?.receivable ?? null);

  public constructor() {
    effect(() => {
      const id = this.personId();
      untracked(() => void this.load(id));
    });
  }

  protected date(isoDate: string): string {
    return DATE.format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
  }

  protected monthLabel(isoDate: string): string {
    return ReferenceMonth.fromIsoDate(isoDate).format();
  }

  protected open(share: OpenShare): number {
    return share.expectedAmountCents - share.receivedAmountCents - share.writtenOffAmountCents;
  }

  /** Padrões da baixa: o que falta, a subcategoria do item e o mês atual (UC-43). */
  protected startWriteOff(share: OpenShare): void {
    const known = this.store.expenseOptions().some((option) => option.id === share.subcategoryId);
    this.error.set(null);
    this.draft.set({
      splitShareId: share.splitShareId,
      amountCents: this.open(share),
      subcategoryId: known ? share.subcategoryId : (this.store.expenseOptions()[0]?.id ?? ''),
      month: ReferenceMonth.fromInstant(new Date()).toIsoDate().slice(0, 7),
      reason: '',
    });
  }

  protected updateDraft(changes: Partial<WriteOffDraft>): void {
    this.draft.update((draft) => (draft ? { ...draft, ...changes } : draft));
  }

  protected async confirmWriteOff(): Promise<void> {
    const draft = this.draft();
    if (!draft || !draft.amountCents || !draft.subcategoryId || !draft.month) return;
    await this.run(async () => {
      this.detail.set(
        await this.store.writeOff({
          splitShareId: draft.splitShareId,
          amountCents: draft.amountCents!,
          subcategoryId: draft.subcategoryId,
          referenceMonth: `${draft.month}-01`,
          reason: draft.reason.trim() || null,
        }),
      );
      this.draft.set(null);
      this.notice.set('Baixa registrada: virou despesa do casal no mês escolhido.');
    });
  }

  protected async undo(writeOff: RefundWriteOff): Promise<void> {
    if (
      !(await this.confirm.ask('Desfazer esta baixa? A parte volta a ficar em aberto.', 'Desfazer'))
    )
      return;
    await this.run(async () => {
      await this.store.undoWriteOff(writeOff);
      await this.load(this.personId());
      this.notice.set('Baixa desfeita.');
    });
  }

  protected async applyCredit(): Promise<void> {
    await this.run(async () => {
      const applied = await this.store.applyCredit(this.personId());
      await this.load(this.personId());
      this.notice.set(
        applied > 0
          ? 'Crédito aplicado nas partes mais antigas.'
          : 'Nenhuma parte em aberto para o crédito (ou o reembolso é de uma conta da outra pessoa).',
      );
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await action();
      this.store.refresh();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        await this.load(this.personId());
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async load(personId: string): Promise<void> {
    try {
      this.detail.set(await this.store.person(personId));
    } catch (error) {
      this.loadError.set(errorMessageOf(error));
    }
  }
}
