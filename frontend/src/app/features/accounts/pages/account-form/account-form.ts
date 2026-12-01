import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { DomainExceptionCode, HistoryKind } from '@financeiro/shared';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { FieldError } from '../../../../ui/field-error/field-error';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { ACCOUNT_TYPE_OPTIONS, SHARED_OWNER } from '../../account-labels';
import { LucideChevronLeft } from '@lucide/angular';
import {
  type AccountFormModel,
  accountToForm,
  createAccountForm,
  emptyAccountForm,
  formToBody,
} from '../../forms/account.form';
import { AccountsStore } from '../../state/accounts.store';
import { RecordHistory } from '../../../history/record-history';

/** Data de hoje em São Paulo, `AAAA-MM-DD`. */
function todayInSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** Cadastro (rota `new`) e edição (rota `:accountId`) de conta. */
@Component({
  selector: 'app-account-form',
  imports: [
    LucideChevronLeft,
    RecordHistory,
    FormField,
    FormRoot,
    RouterLink,
    FieldError,
    MoneyInput,
  ],
  templateUrl: './account-form.html',
})
export class AccountForm {
  protected readonly HistoryKind = HistoryKind;
  private readonly router = inject(Router);
  protected readonly store = inject(AccountsStore);

  /** Parâmetro da rota; ausente no cadastro. */
  public readonly accountId = input<string>();

  protected readonly typeOptions = ACCOUNT_TYPE_OPTIONS;
  protected readonly sharedOwner = SHARED_OWNER;
  protected readonly serverError = signal<string | null>(null);
  protected readonly newInstitutionOpen = signal(false);
  protected readonly newInstitutionName = signal('');
  protected readonly busy = signal(false);

  protected readonly account = computed(() => {
    const id = this.accountId();
    return id ? this.store.findAccount(id) : undefined;
  });
  protected readonly isEdit = computed(() => this.accountId() !== undefined);

  /** Instituições ativas e, na edição, a atual mesmo que arquivada. */
  protected readonly institutionOptions = computed(() => {
    const currentId = this.account()?.institutionId;
    return this.store
      .institutions()
      .filter((institution) => institution.isActive() || institution.id === currentId);
  });

  protected readonly model = signal<AccountFormModel>(emptyAccountForm(todayInSaoPaulo()));
  protected readonly accountForm = createAccountForm(this.model, () => this.save());

  private loadedId: string | null = null;

  public constructor() {
    // Na edição, preenche o formulário assim que a conta chega do store (uma vez por conta).
    effect(() => {
      const account = this.account();
      if (account && account.id !== this.loadedId) {
        this.loadedId = account.id;
        this.model.set(accountToForm(account));
      }
    });
  }

  protected async addInstitution(): Promise<void> {
    const name = this.newInstitutionName().trim();
    if (!name) return;
    this.serverError.set(null);
    try {
      const institution = await this.store.createInstitution(name);
      this.model.update((model) => ({ ...model, institutionId: institution.id }));
      this.newInstitutionName.set('');
      this.newInstitutionOpen.set(false);
    } catch (error) {
      this.serverError.set(errorMessageOf(error));
    }
  }

  protected async setArchived(archived: boolean): Promise<void> {
    const account = this.account();
    if (!account) return;
    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.store.updateAccount(account.id, { archived, updatedAt: account.updatedAt });
      await this.router.navigateByUrl('/accounts');
    } catch (error) {
      this.handleError(error);
    } finally {
      this.busy.set(false);
    }
  }

  private async save(): Promise<undefined> {
    this.serverError.set(null);
    const body = formToBody(this.model());
    try {
      const account = this.account();
      if (account) {
        await this.store.updateAccount(account.id, { ...body, updatedAt: account.updatedAt });
      } else {
        await this.store.createAccount(body);
      }
      await this.router.navigateByUrl('/accounts');
    } catch (error) {
      this.handleError(error);
    }
    return undefined;
  }

  private handleError(error: unknown): void {
    this.serverError.set(errorMessageOf(error));
    if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
      // Traz a versão do outro usuário; o formulário é preenchido de novo com ela.
      this.loadedId = null;
      this.store.refresh();
    }
  }
}
