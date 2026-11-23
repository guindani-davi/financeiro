import type { MatchKind } from '../models/match.model.js';

/** Identifica uma sugestão; ignorar usa só isto. */
export interface MatchRef {
  kind: MatchKind;
  firstId: string;
  secondId: string;
}

/** Aceitar: com as versões que a pessoa viu (optimistic locking das duas pontas). */
export interface AcceptMatchBody extends MatchRef {
  firstUpdatedAt: string;
  secondUpdatedAt: string;
}
