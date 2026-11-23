import type { AcceptMatchBody, MatchKind, MatchRef } from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';

export abstract class IMatchesRepository {
  /** find_match_suggestions: só entre transações que quem vê pode ver. */
  public abstract suggestions(viewerId: string): Promise<MatchRef[]>;

  /** accept_match; false = alguma ponta mudou desde a leitura. */
  public abstract accept(
    body: AcceptMatchBody,
    linkId: string,
    audit: AuditStamp,
  ): Promise<boolean>;

  public abstract dismiss(
    id: string,
    userId: string,
    kind: MatchKind,
    firstId: string,
    secondId: string,
    at: string,
  ): Promise<void>;
}
