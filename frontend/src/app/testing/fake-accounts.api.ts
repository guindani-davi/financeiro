import {
  Account,
  type CardSummary,
  type CreateAccountBody,
  type CreateInstitutionBody,
  DomainExceptionCode,
  Institution,
  SafeUser,
  type UpdateAccountBody,
  type UpdateInstitutionBody,
} from '@financeiro/shared';
import { type Observable, of, throwError } from 'rxjs';
import { ApiError } from '../core/http/api-error';
import { IAccountsApi } from '../features/accounts/data/i.accounts.api';

export const DAVI = new SafeUser('user-davi', 'Davi', 'davi@example.com');
export const JOSY = new SafeUser('user-josy', 'Josy', 'josy@example.com');
export const ITAU = new Institution('inst-itau', 'Itaú', null, '2026-11-22T12:00:00.000Z');
export const OLD_BANK = new Institution(
  'inst-old',
  'Banco antigo',
  '2026-11-01T00:00:00.000Z',
  '2026-11-22T12:00:00.000Z',
);

/** IAccountsApi em memória, com o mesmo optimistic locking da API. */
export class FakeAccountsApi extends IAccountsApi {
  public readonly accounts: Account[] = [];
  public readonly institutions: Institution[] = [ITAU, OLD_BANK];
  public readonly owners: SafeUser[] = [DAVI, JOSY];
  public readonly created: CreateAccountBody[] = [];
  private tick = 0;

  public listAccounts(): Observable<Account[]> {
    return of([...this.accounts]);
  }

  public getAccount(id: string): Observable<Account> {
    const found = this.accounts.find((account) => account.id === id);
    return found ? of(found) : throwError(() => this.notFound());
  }

  public createAccount(body: CreateAccountBody): Observable<Account> {
    this.created.push(body);
    const account = new Account(
      `acc-${this.accounts.length + 1}`,
      body.ownerId,
      body.institutionId,
      body.type,
      body.nickname,
      body.openingBalanceCents,
      body.openingBalanceDate,
      body.openingBalanceCents,
      null,
      this.timestamp(),
      body.closingDay ?? null,
      body.dueDay ?? null,
    );
    this.accounts.push(account);
    return of(account);
  }

  public updateAccount(id: string, body: UpdateAccountBody): Observable<Account> {
    const index = this.accounts.findIndex((account) => account.id === id);
    const current = this.accounts[index];
    if (!current) return throwError(() => this.notFound());
    if (current.updatedAt !== body.updatedAt) {
      return throwError(
        () =>
          new ApiError(
            DomainExceptionCode.CONCURRENT_MODIFICATION,
            'Este registro foi alterado por outra pessoa. Recarregue e tente de novo.',
            409,
          ),
      );
    }
    const updated = new Account(
      current.id,
      body.ownerId === undefined ? current.ownerId : body.ownerId,
      body.institutionId ?? current.institutionId,
      body.type ?? current.type,
      body.nickname ?? current.nickname,
      body.openingBalanceCents ?? current.openingBalanceCents,
      body.openingBalanceDate ?? current.openingBalanceDate,
      body.openingBalanceCents ?? current.balanceCents,
      body.archived === undefined
        ? current.archivedAt
        : body.archived
          ? '2026-11-22T12:00:00.000Z'
          : null,
      this.timestamp(),
      body.closingDay === undefined ? current.closingDay : body.closingDay,
      body.dueDay === undefined ? current.dueDay : body.dueDay,
    );
    this.accounts[index] = updated;
    return of(updated);
  }

  public listInstitutions(): Observable<Institution[]> {
    return of([...this.institutions]);
  }

  public createInstitution(body: CreateInstitutionBody): Observable<Institution> {
    const institution = new Institution(
      `inst-${this.institutions.length + 1}`,
      body.name,
      null,
      this.timestamp(),
    );
    this.institutions.push(institution);
    return of(institution);
  }

  public updateInstitution(id: string, body: UpdateInstitutionBody): Observable<Institution> {
    const index = this.institutions.findIndex((institution) => institution.id === id);
    const current = this.institutions[index];
    if (!current) return throwError(() => this.notFound());
    const updated = new Institution(
      current.id,
      body.name ?? current.name,
      body.archived === undefined ? current.archivedAt : body.archived ? this.timestamp() : null,
      this.timestamp(),
    );
    this.institutions[index] = updated;
    return of(updated);
  }

  public cardSummary: CardSummary | null = null;

  public getCardSummary(id: string): Observable<CardSummary> {
    return of(
      this.cardSummary ?? {
        accountId: id,
        closingDay: null,
        dueDay: null,
        bills: [],
        closedOpenCents: 0,
        installments: [],
        committedFutureCents: 0,
      },
    );
  }

  public listOwners(): Observable<SafeUser[]> {
    return of([...this.owners]);
  }

  private notFound(): ApiError {
    return new ApiError(DomainExceptionCode.ENTITY_NOT_FOUND, 'Não encontramos a conta.', 404);
  }

  private timestamp(): string {
    return new Date(Date.UTC(2026, 10, 22, 12, 0, this.tick++)).toISOString();
  }
}
