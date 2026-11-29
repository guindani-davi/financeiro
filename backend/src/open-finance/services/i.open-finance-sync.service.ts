import type { BackfillAccountResult, SyncRunSummary } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export interface SyncAllResult {
  readonly connections: number;
  readonly succeeded: number;
  readonly failed: number;
}

/**
 * Sincronização com o Pluggy (UC-21). O cron diário e o botão "Sincronizar agora" chamam o
 * mesmo fluxo; cada conexão tem o seu registro em `sync_runs` e o erro de uma não para as outras.
 */
export abstract class IOpenFinanceSyncService {
  /** Botão: só a própria conexão (a de outra pessoa responde 404). */
  public abstract syncOwn(connectionId: string, context: RequestContext): Promise<SyncRunSummary>;

  /** Cron: todas as conexões ativas, uma de cada vez. */
  public abstract syncAll(): Promise<SyncAllResult>;

  /**
   * Recua o início da importação de uma conta da própria conexão: importa a partir de
   * `fromDate` e leva o saldo inicial para o dia anterior, sem mudar o saldo de hoje.
   */
  public abstract backfill(
    accountId: string,
    fromDate: string,
    context: RequestContext,
  ): Promise<BackfillAccountResult>;
}
