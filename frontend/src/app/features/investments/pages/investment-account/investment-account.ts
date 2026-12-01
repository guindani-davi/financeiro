import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type Account,
  AccountType,
  type CreateInvestmentMovementBody,
  HistoryKind,
  type InvestmentAccountDetail,
  type InvestmentMovement,
  InvestmentMovementKind,
  type InvestmentSnapshot,
  ReferenceMonth,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { LucideChevronLeft } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { WealthNav } from '../../../../layout/wealth-nav/wealth-nav';
import { errorMessageOf } from '../../../../core/http/api-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { InvestmentsApi } from '../../data/investments.api';
import { MOVEMENT_KIND_LABELS, todayInSaoPaulo } from '../../investment-labels';
import { RecordHistory } from '../../../history/record-history';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';

type Panel = 'snapshot' | 'movement' | null;

/**
 * Uma caixinha (UC-50 a UC-52): saldo, retrato do dia, aporte/resgate/ajuste, os meses com o
 * rendimento e o histórico de movimentos e retratos.
 */
@Component({
  selector: 'app-investment-account',
  imports: [
    LucideChevronLeft,
    RecordHistory,
    WealthNav,
    RouterLink,
    MoneyPipe,
    MoneyInput,
    DatePipe,
  ],
  templateUrl: './investment-account.html',
})
export class InvestmentAccountPage {
  private readonly confirm = inject(ConfirmService);
  protected readonly HistoryKind = HistoryKind;
  private readonly api = inject(InvestmentsApi);
  protected readonly Kind = InvestmentMovementKind;
  protected readonly kindLabels = MOVEMENT_KIND_LABELS;

  public readonly accountId = input.required<string>();

  protected readonly data = signal<InvestmentAccountDetail | null>(null);
  protected readonly accounts = signal<Account[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly panel = signal<Panel>(null);

  // Retrato
  protected readonly snapshotDate = signal(todayInSaoPaulo());
  protected readonly snapshotCents = signal<number | null>(null);

  // Movimento
  protected readonly kind = signal<InvestmentMovementKind>(InvestmentMovementKind.DEPOSIT);
  protected readonly movementDate = signal(todayInSaoPaulo());
  protected readonly counterpartId = signal('');
  protected readonly grossCents = signal<number | null>(null);
  protected readonly incomeTaxCents = signal<number | null>(null);
  protected readonly iofCents = signal<number | null>(null);
  /** Ajuste: aumenta (+1) ou diminui (−1) o saldo. */
  protected readonly adjustmentSign = signal<1 | -1>(1);
  protected readonly description = signal('');

  protected readonly account = computed(() =>
    this.accounts().find((account) => account.id === this.accountId()),
  );
  protected readonly checkingAccounts = computed(() =>
    this.accounts().filter(
      (account) => account.type === AccountType.CHECKING && account.archivedAt === null,
    ),
  );
  protected readonly netCents = computed(
    () => (this.grossCents() ?? 0) - (this.incomeTaxCents() ?? 0) - (this.iofCents() ?? 0),
  );
  protected readonly months = computed(() =>
    [...(this.data()?.months ?? [])].sort((a, b) =>
      b.referenceMonth.localeCompare(a.referenceMonth),
    ),
  );

  public constructor() {
    effect(() => {
      const accountId = this.accountId();
      untracked(() => void this.load(accountId));
    });
  }

  protected accountName(id: string | null): string {
    return this.accounts().find((account) => account.id === id)?.nickname ?? '';
  }

  protected monthLabel(isoDate: string): string {
    return ReferenceMonth.fromIsoDate(isoDate).format();
  }

  protected open(panel: Panel): void {
    this.formError.set(null);
    this.panel.set(this.panel() === panel ? null : panel);
    if (panel === 'movement' && !this.counterpartId()) {
      this.counterpartId.set(this.checkingAccounts()[0]?.id ?? '');
    }
  }

  protected saveSnapshot(): Promise<void> {
    const cents = this.snapshotCents();
    if (cents === null || cents < 0) {
      this.formError.set('Informe o saldo que o app do banco mostra.');
      return Promise.resolve();
    }
    return this.run(async () => {
      await firstValueFrom(
        this.api.saveSnapshot(this.accountId(), {
          snapshotDate: this.snapshotDate(),
          balanceCents: cents,
        }),
      );
      this.snapshotCents.set(null);
      this.panel.set(null);
    });
  }

  protected saveMovement(): Promise<void> {
    const gross = this.grossCents();
    const kind = this.kind();
    if (gross === null || gross <= 0) {
      this.formError.set('Informe o valor.');
      return Promise.resolve();
    }
    if (kind !== InvestmentMovementKind.ADJUSTMENT && !this.counterpartId()) {
      this.formError.set('Escolha a conta corrente.');
      return Promise.resolve();
    }
    if (kind === InvestmentMovementKind.WITHDRAWAL && this.netCents() <= 0) {
      this.formError.set('IR e IOF não podem somar o bruto ou mais.');
      return Promise.resolve();
    }
    const body: CreateInvestmentMovementBody = {
      kind,
      movementDate: this.movementDate(),
      grossCents:
        kind === InvestmentMovementKind.ADJUSTMENT ? gross * this.adjustmentSign() : gross,
      ...(kind === InvestmentMovementKind.WITHDRAWAL && {
        incomeTaxCents: this.incomeTaxCents() ?? 0,
        iofCents: this.iofCents() ?? 0,
      }),
      ...(kind !== InvestmentMovementKind.ADJUSTMENT && {
        counterpartAccountId: this.counterpartId(),
      }),
      ...(this.description().trim() && { description: this.description().trim() }),
    };
    return this.run(async () => {
      await firstValueFrom(this.api.createMovement(this.accountId(), body));
      this.grossCents.set(null);
      this.incomeTaxCents.set(null);
      this.iofCents.set(null);
      this.description.set('');
      this.panel.set(null);
    });
  }

  protected async deleteMovement(movement: InvestmentMovement): Promise<void> {
    const label = this.kindLabels[movement.kind].toLowerCase();
    if (
      !(await this.confirm.ask(
        movement.counterpartAccountId
          ? `Excluir o ${label}? O lançamento na conta corrente também sai.`
          : `Excluir o ${label}?`,
        'Excluir',
      ))
    ) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await firstValueFrom(this.api.archiveMovement(this.accountId(), movement.id));
    });
  }

  protected async deleteSnapshot(snapshot: InvestmentSnapshot): Promise<void> {
    if (!(await this.confirm.ask('Excluir este retrato?', 'Excluir'))) return Promise.resolve();
    return this.run(async () => {
      await firstValueFrom(this.api.deleteSnapshot(this.accountId(), snapshot.id));
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.formError.set(null);
    try {
      await action();
      await this.load(this.accountId());
    } catch (error) {
      this.formError.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(accountId: string): Promise<void> {
    try {
      const [data, accounts] = await Promise.all([
        firstValueFrom(this.api.detail(accountId)),
        firstValueFrom(this.api.listAccounts()),
      ]);
      this.accounts.set(accounts);
      this.data.set(data);
      this.error.set(null);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }
}
