import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type Account,
  ACCOUNT_NICKNAME_MAX_LENGTH,
  AccountType,
  type CreateInvestmentMovementBody,
  HistoryKind,
  type InvestmentAccountDetail,
  type InvestmentMovement,
  InvestmentMovementKind,
  type InvestmentSnapshot,
  DomainExceptionCode,
  ReferenceMonth,
  type SafeUser,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { LucideChevronLeft, LucidePencil } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { WealthNav } from '../../../../layout/wealth-nav/wealth-nav';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { InvestmentsApi } from '../../data/investments.api';
import { MOVEMENT_KIND_LABELS, todayInSaoPaulo } from '../../investment-labels';
import { RecordHistory } from '../../../history/record-history';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

type Panel = 'snapshot' | 'movement' | null;

/**
 * Uma caixinha (UC-50 a UC-52): saldo, retrato do dia, aporte/resgate/ajuste, os meses com o
 * rendimento e o histórico de movimentos e retratos.
 */
@Component({
  selector: 'app-investment-account',
  imports: [
    LucideChevronLeft,
    LucidePencil,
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
  private readonly injector = inject(Injector);
  protected readonly Kind = InvestmentMovementKind;
  protected readonly kindLabels = MOVEMENT_KIND_LABELS;

  public readonly accountId = input.required<string>();

  protected readonly data = signal<InvestmentAccountDetail | null>(null);
  protected readonly accounts = signal<Account[]>([]);
  private readonly users = signal<SafeUser[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly panel = signal<Panel>(null);

  // Renomear (troca o apelido da conta)
  protected readonly nameMaxLength = ACCOUNT_NICKNAME_MAX_LENGTH;
  protected readonly renaming = signal(false);
  protected readonly nameDraft = signal('');
  protected readonly nameError = signal<string | null>(null);
  protected readonly savingName = signal(false);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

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
  /** Caixinha arquivada: só dá para excluir movimentos e retratos. */
  protected readonly archived = computed(() => (this.account()?.archivedAt ?? null) !== null);
  protected readonly checkingAccounts = computed(() =>
    this.accounts().filter(
      (account) => account.type === AccountType.CHECKING && account.archivedAt === null,
    ),
  ); /** As correntes por dono, como nos outros seletores de conta. */
  protected readonly checkingGroups = computed(() =>
    groupAccountsByOwner(this.checkingAccounts(), this.users()),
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

  protected startRename(): void {
    this.nameDraft.set(this.account()?.nickname ?? '');
    this.nameError.set(null);
    this.renaming.set(true);
    afterNextRender(() => this.nameInput()?.nativeElement.select(), { injector: this.injector });
  }

  protected cancelRename(): void {
    this.renaming.set(false);
    this.nameError.set(null);
  }

  protected async saveRename(): Promise<void> {
    const account = this.account();
    if (!account || this.savingName()) return;
    const nickname = this.nameDraft().trim();
    if (!nickname) {
      this.nameError.set('Informe o nome da caixinha');
      return;
    }
    if (nickname.length > this.nameMaxLength) {
      this.nameError.set(`O nome pode ter até ${this.nameMaxLength} caracteres`);
      return;
    }
    if (nickname === account.nickname) {
      this.cancelRename();
      return;
    }
    this.savingName.set(true);
    this.nameError.set(null);
    try {
      const updated = await firstValueFrom(
        this.api.renameAccount(account.id, nickname, account.updatedAt),
      );
      this.accounts.update((accounts) =>
        accounts.map((candidate) => (candidate.id === updated.id ? updated : candidate)),
      );
      this.renaming.set(false);
    } catch (error) {
      this.nameError.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        await this.load(this.accountId());
      }
    } finally {
      this.savingName.set(false);
    }
  }

  protected open(panel: Panel): void {
    this.formError.set(null);
    this.panel.set(this.panel() === panel ? null : panel);
    if (panel === 'movement' && !this.counterpartId()) {
      this.counterpartId.set(this.checkingGroups()[0]?.accounts[0]?.id ?? '');
    }
  }

  protected saveSnapshot(): Promise<void> {
    const cents = this.snapshotCents();
    if (cents === null || cents < 0) {
      this.formError.set('Informe o saldo que o app do banco mostra');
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
      this.formError.set('Informe o valor');
      return Promise.resolve();
    }
    if (kind !== InvestmentMovementKind.ADJUSTMENT && !this.counterpartId()) {
      this.formError.set('Escolha a conta corrente');
      return Promise.resolve();
    }
    if (kind === InvestmentMovementKind.WITHDRAWAL && this.netCents() <= 0) {
      this.formError.set('IR e IOF não podem somar o bruto ou mais');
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
      const [data, accounts, users] = await Promise.all([
        firstValueFrom(this.api.detail(accountId)),
        firstValueFrom(this.api.listAccounts()),
        firstValueFrom(this.api.listUsers()),
      ]);
      this.accounts.set(accounts);
      this.users.set(users);
      this.data.set(data);
      this.error.set(null);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }
}
