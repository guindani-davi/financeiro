import type { CommitmentOccurrence, OccurrenceSuggestion, Transaction } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  DismissOccurrenceSuggestionBodyDTO,
  OccurrencesQueryDTO,
  ReopenOccurrenceBodyDTO,
  SettleOccurrenceBodyDTO,
  SkipOccurrenceBodyDTO,
  UpdateOccurrenceBodyDTO,
} from '../dtos/commitment.dtos.js';

export abstract class ICommitmentOccurrencesController {
  public abstract list(
    query: OccurrencesQueryDTO,
    context: RequestContext,
  ): Promise<CommitmentOccurrence[]>;

  public abstract update(
    id: string,
    body: UpdateOccurrenceBodyDTO,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  public abstract settle(
    id: string,
    body: SettleOccurrenceBodyDTO,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  public abstract skip(
    id: string,
    body: SkipOccurrenceBodyDTO,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  public abstract reopen(
    id: string,
    body: ReopenOccurrenceBodyDTO,
    context: RequestContext,
  ): Promise<CommitmentOccurrence>;

  public abstract suggestions(context: RequestContext): Promise<OccurrenceSuggestion[]>;

  public abstract dismissSuggestion(
    body: DismissOccurrenceSuggestionBodyDTO,
    context: RequestContext,
  ): Promise<void>;

  public abstract candidates(id: string, context: RequestContext): Promise<Transaction[]>;
}
