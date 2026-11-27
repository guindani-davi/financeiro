import type {
  Commitment,
  CommitmentOccurrence,
  CreateCommitmentBody,
  DismissOccurrenceSuggestionBody,
  OccurrenceSuggestion,
  ReopenOccurrenceBody,
  SettleOccurrenceBody,
  SkipOccurrenceBody,
  Transaction,
  UpdateCommitmentBody,
  UpdateOccurrenceBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export interface DailyPlanningResult {
  readonly occurrencesCreated: number;
}

/**
 * Compromissos e ocorrências (UC-30 a UC-32). Do casal: os dois veem e alteram tudo (G15).
 */
export abstract class ICommitmentsService {
  public abstract list(context: RequestContext): Promise<Commitment[]>;

  public abstract create(body: CreateCommitmentBody, context: RequestContext): Promise<Commitment>;

  public abstract update(
    id: string,
    body: UpdateCommitmentBody,
    context: RequestContext,
  ): Promise<Commitment>;

  /** Gera o que falta do mês (G18) e devolve as ocorrências, por vencimento. */
  public abstract listOccurrences(
    referenceMonth: string,
    context: RequestContext,
  ): Promise<CommitmentOccurrence[]>;

  public abstract updateOccurrence(
    id: string,
    body: UpdateOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  public abstract settle(
    id: string,
    body: SettleOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  public abstract skip(
    id: string,
    body: SkipOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  public abstract reopen(
    id: string,
    body: ReopenOccurrenceBody,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  /** Transações que podem pagar a ocorrência, as mais perto do vencimento primeiro. */
  public abstract candidates(id: string, context: RequestContext): Promise<Transaction[]>;

  /** Sugestões de vínculo (UC-32), com a privacidade aplicada. Aceitar = `settle`. */
  public abstract listSuggestions(context: RequestContext): Promise<OccurrenceSuggestion[]>;

  /** A sugestão não volta para quem ignorou. */
  public abstract dismissSuggestion(
    body: DismissOccurrenceSuggestionBody,
    context: RequestContext,
  ): Promise<void>;

  /** Job diário: ocorrências do mês atual e do seguinte. */
  public abstract runDailyPlanning(): Promise<DailyPlanningResult>;
}
