import type {
  ApplyCreditResponse,
  CreateWriteOffBody,
  PersonReceivableDetail,
  ReceivablesSummary,
  Account,
  AllowanceSummary,
  SaveAllowanceBody,
  BudgetMonth,
  BudgetScope,
  SaveBudgetLineBody,
  SaveBudgetOverrideBody,
  SetBudgetModeBody,
  Category,
  Commitment,
  CommitmentOccurrence,
  CreateCommitmentBody,
  DismissOccurrenceSuggestionBody,
  OccurrenceSuggestion,
  ReopenOccurrenceBody,
  SafeUser,
  SettleOccurrenceBody,
  SkipOccurrenceBody,
  Transaction,
  UpdateCommitmentBody,
  UpdateOccurrenceBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';

/** Rotas de compromissos e ocorrências (fase 3) e os dados de apoio dos formulários. */
export abstract class IPlanningApi {
  public abstract listCommitments(): Observable<Commitment[]>;

  public abstract createCommitment(body: CreateCommitmentBody): Observable<Commitment>;

  public abstract updateCommitment(id: string, body: UpdateCommitmentBody): Observable<Commitment>;

  /** `referenceMonth` = `AAAA-MM-01`. */
  public abstract listOccurrences(referenceMonth: string): Observable<CommitmentOccurrence[]>;

  public abstract updateOccurrence(
    id: string,
    body: UpdateOccurrenceBody,
  ): Observable<CommitmentOccurrence>;

  public abstract settle(id: string, body: SettleOccurrenceBody): Observable<CommitmentOccurrence>;

  public abstract skip(id: string, body: SkipOccurrenceBody): Observable<CommitmentOccurrence>;

  public abstract reopen(id: string, body: ReopenOccurrenceBody): Observable<CommitmentOccurrence>;

  public abstract candidates(id: string): Observable<Transaction[]>;

  /** Sugestões de vínculo (UC-32). Aceitar = `settle`. */
  public abstract listSuggestions(): Observable<OccurrenceSuggestion[]>;

  public abstract dismissSuggestion(body: DismissOccurrenceSuggestionBody): Observable<void>;

  /** Orçamento do mês (UC-35). */
  public abstract getBudget(referenceMonth: string, scope?: BudgetScope): Observable<BudgetMonth>;

  public abstract setBudgetMode(referenceMonth: string, body: SetBudgetModeBody): Observable<void>;

  public abstract saveBudgetLine(body: SaveBudgetLineBody): Observable<void>;

  public abstract saveBudgetOverride(
    referenceMonth: string,
    categoryId: string,
    body: SaveBudgetOverrideBody,
  ): Observable<void>;

  public abstract deleteBudgetOverride(
    referenceMonth: string,
    categoryId: string,
  ): Observable<void>;

  /** Mesada de cada um no mês (UC-36). */
  public abstract getAllowanceSummary(referenceMonth: string): Observable<AllowanceSummary>;

  public abstract saveAllowance(body: SaveAllowanceBody): Observable<void>;

  public abstract listAccounts(): Observable<Account[]>;

  public abstract listCategories(): Observable<Category[]>;

  /** A receber por pessoa (UC-44). */
  public abstract getReceivables(): Observable<ReceivablesSummary>;

  public abstract getPersonReceivable(personId: string): Observable<PersonReceivableDetail>;

  /** Dar baixa numa parte (UC-43). */
  public abstract createWriteOff(body: CreateWriteOffBody): Observable<PersonReceivableDetail>;

  public abstract undoWriteOff(id: string, updatedAt: string): Observable<void>;

  public abstract applyCredit(personId: string): Observable<ApplyCreditResponse>;

  public abstract listUsers(): Observable<SafeUser[]>;
}
