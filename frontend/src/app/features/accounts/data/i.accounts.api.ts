import type {
  Account,
  CardSummary,
  CreateAccountBody,
  CreateInstitutionBody,
  Institution,
  SafeUser,
  UpdateAccountBody,
  UpdateInstitutionBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';

/** Rotas /api/accounts, /api/institutions e /api/users usadas pela feature de contas. */
export abstract class IAccountsApi {
  public abstract listAccounts(): Observable<Account[]>;

  public abstract getAccount(id: Account['id']): Observable<Account>;

  public abstract createAccount(body: CreateAccountBody): Observable<Account>;

  public abstract updateAccount(id: Account['id'], body: UpdateAccountBody): Observable<Account>;

  public abstract listInstitutions(): Observable<Institution[]>;

  public abstract createInstitution(body: CreateInstitutionBody): Observable<Institution>;

  public abstract updateInstitution(
    id: Institution['id'],
    body: UpdateInstitutionBody,
  ): Observable<Institution>;

  /** Faturas e parcelamentos de um cartão (UC-18). */
  public abstract getCardSummary(id: Account['id']): Observable<CardSummary>;

  /** Usuários ativos: as opções de dono de uma conta. */
  public abstract listOwners(): Observable<SafeUser[]>;
}
