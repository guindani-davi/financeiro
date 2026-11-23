import type { MatchSuggestion } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { AcceptMatchBodyDTO, MatchRefDTO } from '../dtos/match.dtos.js';

export abstract class IMatchesController {
  public abstract list(context: RequestContext): Promise<MatchSuggestion[]>;

  public abstract accept(body: AcceptMatchBodyDTO, context: RequestContext): Promise<void>;

  public abstract dismiss(body: MatchRefDTO, context: RequestContext): Promise<void>;
}
