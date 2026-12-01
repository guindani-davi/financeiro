import type { InvestmentMovement, InvestmentSnapshot } from '@financeiro/shared';
import type { InvestmentMovementData } from '../mappers/investment.mapper.js';
import type { InvestmentMonthRow } from '../policies/investment-yield.js';

export abstract class IInvestmentsRepository {
  /** Saldo (G28) de cada conta pedida. */
  public abstract balances(accountIds: readonly string[]): Promise<Map<string, number>>;

  /** Data do último retrato de cada conta pedida (ausente = sem retrato). */
  public abstract lastSnapshotDates(accountIds: readonly string[]): Promise<Map<string, string>>;

  /** Contas (dentre as pedidas) com algum retrato entre as datas (`AAAA-MM-DD`, inclusive). */
  public abstract withSnapshotBetween(
    accountIds: readonly string[],
    from: string,
    to: string,
  ): Promise<Set<string>>;

  /** Meses de todas as contas de investimento ativas, de `from` a `to` (`AAAA-MM-01`). */
  public abstract months(from: string, to: string): Promise<InvestmentMonthRow[]>;

  /** Do mais recente ao mais antigo. */
  public abstract listSnapshots(accountId: string): Promise<InvestmentSnapshot[]>;

  /** Grava o retrato do dia: atualiza o do mesmo dia ou cria (sem upsert). */
  public abstract saveSnapshot(
    id: string,
    accountId: string,
    snapshotDate: string,
    balanceCents: number,
    actorId: string,
  ): Promise<InvestmentSnapshot>;

  /** `false` = não existe nessa conta. */
  public abstract deleteSnapshot(accountId: string, id: string): Promise<boolean>;

  /** Movimentos ativos, do mais recente ao mais antigo, com a conta corrente ligada. */
  public abstract listMovements(accountId: string): Promise<InvestmentMovement[]>;

  public abstract createMovement(data: InvestmentMovementData, actorId: string): Promise<void>;

  /** Arquiva o movimento e as pontas. `false` = não existe (ativo) nessa conta. */
  public abstract archiveMovement(accountId: string, id: string, actorId: string): Promise<boolean>;
}
