import type { AcceptMatchBody, MatchRef, MatchSuggestion } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/**
 * Casamentos de transações (UC-25). Tudo é sugestão: a pessoa aceita ou ignora. Só aparecem
 * pares que ela vê, com alguma ponta a revisar e ao menos uma ponta numa conta dela.
 */
export abstract class IMatchesService {
  public abstract list(context: RequestContext): Promise<MatchSuggestion[]>;

  /**
   * Transferência: qualquer um dos dois aceita (G1). Pagamento de fatura e lançamento repetido:
   * só quem pode alterar as duas pontas.
   */
  public abstract accept(body: AcceptMatchBody, context: RequestContext): Promise<void>;

  /** A sugestão não volta para quem ignorou. */
  public abstract dismiss(body: MatchRef, context: RequestContext): Promise<void>;
}
