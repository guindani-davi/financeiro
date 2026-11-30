import type { AllowanceAllocation } from '@financeiro/shared';

export type StoredAllocation = AllowanceAllocation & { readonly userId: string };

/** Aporte recente (candidato a receber destinação, UC-37). */
export interface RecentDeposit {
  readonly id: string;
  readonly accountId: string;
  readonly movementDate: string;
  readonly grossCents: number;
}

export interface NewAllocation {
  readonly id: string;
  readonly userId: string;
  readonly reserveId: string;
  readonly investmentMovementId: string;
  readonly amountCents: number;
  readonly allocatedOn: string;
}

/** Destinações da sobra da mesada (UC-37, G32). */
export abstract class IAllocationsRepository {
  /** Ativas, de todos (a privacidade fica no serviço). */
  public abstract listActive(): Promise<StoredAllocation[]>;

  /** Aportes ativos desde `fromDate` (`AAAA-MM-DD`). */
  public abstract recentDeposits(fromDate: string): Promise<RecentDeposit[]>;

  public abstract create(allocation: NewAllocation, actorId: string): Promise<void>;

  /** Desfaz (arquiva) a destinação de `userId`. `false` = não existe (ativa) para ele. */
  public abstract archive(id: string, userId: string, actorId: string): Promise<boolean>;
}
