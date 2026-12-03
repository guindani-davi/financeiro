import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type Account,
  type SafeUser,
  AccountType,
  HistoryKind,
  ReferenceMonth,
  type ReserveLink,
  ReserveShareKind,
  type ReserveSummary,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { LucideChevronLeft } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { WealthNav } from '../../../../layout/wealth-nav/wealth-nav';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { todayInSaoPaulo } from '../../../investments/investment-labels';
import { ReservesApi } from '../../data/reserves.api';
import { parsePercent, projectionLabel, shareLabel } from '../../reserve-labels';
import { RecordHistory } from '../../../history/record-history';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

/**
 * Uma reserva (UC-53, UC-54): dados, caixinhas vinculadas (com vigência), saldo mês a mês e
 * projeção.
 */
@Component({
  selector: 'app-reserve-detail',
  imports: [
    LucideChevronLeft,
    RecordHistory,
    RouterLink,
    MoneyPipe,
    MoneyInput,
    DatePipe,
    WealthNav,
  ],
  templateUrl: './reserve-detail.html',
})
export class ReserveDetailPage {
  protected readonly HistoryKind = HistoryKind;
  private readonly api = inject(ReservesApi);
  protected readonly Kind = ReserveShareKind;
  protected readonly shareLabel = shareLabel;
  protected readonly projectionLabel = projectionLabel;

  public readonly reserveId = input.required<string>();

  protected readonly data = signal<ReserveSummary | null>(null);
  protected readonly accounts = signal<Account[]>([]);
  private readonly users = signal<SafeUser[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly editing = signal(false);
  protected readonly linking = signal(false);
  /** Vínculo sendo encerrado e a data. */
  protected readonly ending = signal<{ linkId: string; validTo: string } | null>(null);

  // Edição
  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly targetCents = signal<number | null>(null);
  protected readonly targetDate = signal('');
  protected readonly priority = signal(0);

  // Novo vínculo
  protected readonly linkAccountId = signal('');
  protected readonly linkKind = signal<ReserveShareKind>(ReserveShareKind.FULL);
  protected readonly linkAmountCents = signal<number | null>(null);
  protected readonly linkPercent = signal('');
  protected readonly linkFrom = signal(todayInSaoPaulo());

  protected readonly boxes = computed(() =>
    this.accounts().filter(
      (account) => account.type === AccountType.INVESTMENT && account.archivedAt === null,
    ),
  ); /** As caixinhas por dono, como nos outros seletores de conta. */
  protected readonly boxGroups = computed(() => groupAccountsByOwner(this.boxes(), this.users()));

  protected readonly months = computed(() => [...(this.data()?.months ?? [])].reverse());

  public constructor() {
    effect(() => {
      const id = this.reserveId();
      untracked(() => void this.load(id));
    });
  }

  protected accountName(id: string): string {
    return this.accounts().find((account) => account.id === id)?.nickname ?? 'Conta';
  }

  protected monthLabel(isoDate: string): string {
    return ReferenceMonth.fromIsoDate(isoDate).format();
  }

  protected isCurrent(link: ReserveLink): boolean {
    const today = todayInSaoPaulo();
    return link.validFrom <= today && (link.validTo === null || today < link.validTo);
  }

  protected startEdit(): void {
    const reserve = this.data()?.reserve;
    if (!reserve) return;
    this.name.set(reserve.name);
    this.description.set(reserve.description ?? '');
    this.targetCents.set(reserve.targetCents);
    this.targetDate.set(reserve.targetDate ?? '');
    this.priority.set(reserve.priority);
    this.formError.set(null);
    this.editing.set(true);
  }

  protected openLinkForm(): void {
    this.formError.set(null);
    this.linking.set(!this.linking());
    if (!this.linkAccountId()) this.linkAccountId.set(this.boxGroups()[0]?.accounts[0]?.id ?? '');
  }

  protected save(archived?: boolean): Promise<void> {
    const reserve = this.data()?.reserve;
    if (!reserve) return Promise.resolve();
    const editing = this.editing();
    if (editing && !this.name().trim()) {
      this.formError.set('Dê um nome à reserva.');
      return Promise.resolve();
    }
    return this.run(async () => {
      const summary = await firstValueFrom(
        this.api.update(reserve.id, {
          name: editing ? this.name().trim() : reserve.name,
          description: editing ? this.description().trim() || null : reserve.description,
          targetCents: editing ? this.targetCents() : reserve.targetCents,
          targetDate: editing ? this.targetDate() || null : reserve.targetDate,
          priority: editing ? this.priority() : reserve.priority,
          archived: archived ?? reserve.archived,
          updatedAt: reserve.updatedAt,
        }),
      );
      this.data.set(summary);
      this.editing.set(false);
    });
  }

  protected addLink(): Promise<void> {
    const kind = this.linkKind();
    const shareValue =
      kind === ReserveShareKind.FULL
        ? null
        : kind === ReserveShareKind.AMOUNT
          ? this.linkAmountCents()
          : parsePercent(this.linkPercent());
    if (!this.linkAccountId()) {
      this.formError.set('Escolha a caixinha.');
      return Promise.resolve();
    }
    if (kind !== ReserveShareKind.FULL && (shareValue === null || shareValue <= 0)) {
      this.formError.set(
        kind === ReserveShareKind.AMOUNT
          ? 'Informe o valor.'
          : 'Informe o percentual, de 0,01 a 100.',
      );
      return Promise.resolve();
    }
    return this.run(async () => {
      this.data.set(
        await firstValueFrom(
          this.api.addLink(this.reserveId(), {
            accountId: this.linkAccountId(),
            shareKind: kind,
            shareValue,
            validFrom: this.linkFrom(),
          }),
        ),
      );
      this.linking.set(false);
      this.linkAmountCents.set(null);
      this.linkPercent.set('');
    });
  }

  protected endLink(): Promise<void> {
    const ending = this.ending();
    if (!ending) return Promise.resolve();
    return this.run(async () => {
      this.data.set(
        await firstValueFrom(
          this.api.endLink(this.reserveId(), ending.linkId, { validTo: ending.validTo }),
        ),
      );
      this.ending.set(null);
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.formError.set(null);
    try {
      await action();
    } catch (error) {
      this.formError.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    try {
      const [reserves, accounts, users] = await Promise.all([
        firstValueFrom(this.api.list()),
        firstValueFrom(this.api.listAccounts()),
        firstValueFrom(this.api.listUsers()),
      ]);
      this.accounts.set(accounts);
      this.users.set(users);
      const found = reserves.find((item) => item.reserve.id === id);
      if (found) {
        this.data.set(found);
      } else {
        this.error.set('Não encontramos a reserva.');
      }
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }
}
