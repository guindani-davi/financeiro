import type { HistoryEvent, HistoryKind } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/**
 * Histórico no registro (UC-63): quem criou, alterou ou excluiu, quando e o que mudou. Só de
 * registros que a pessoa vê; a mesada do outro fica de fora (G37).
 */
export abstract class IHistoryService {
  /** Lança `EntityNotFoundException` se o registro não existe ou não é visível. */
  public abstract history(
    kind: HistoryKind,
    id: string,
    context: RequestContext,
  ): Promise<HistoryEvent[]>;
}
