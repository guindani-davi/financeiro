import type {
  FinancingContract,
  FinancingInstallment,
  FinancingPaymentCandidate,
  FinancingPrepaymentMode,
  SaveFinancingContractBody,
  SaveFinancingInstallmentBody,
} from '@financeiro/shared';

/** Amortização extra como gravada, com a conta corrente da transferência. */
export interface StoredPrepayment {
  readonly id: string;
  readonly prepaidOn: string;
  readonly amountCents: number;
  readonly mode: FinancingPrepaymentMode;
  readonly reportedBalanceCents: number | null;
  readonly counterpartAccountId: string | null;
}

/** Amortização extra nova, com as pontas da transferência. */
export interface NewPrepayment {
  readonly id: string;
  readonly contractId: string;
  readonly prepaidOn: string;
  readonly amountCents: number;
  readonly mode: FinancingPrepaymentMode;
  readonly reportedBalanceCents: number | null;
  readonly transferId: string;
  readonly outgoingId: string;
  readonly incomingId: string;
  readonly fromAccountId: string;
  readonly toAccountId: string;
  readonly description: string;
}

/** O tipo e o estado de uma despesa a ligar a uma parcela. */
export interface PaymentTransaction {
  readonly id: string;
  readonly type: string;
  readonly archived: boolean;
}

export abstract class IFinancingRepository {
  public abstract findContract(accountId: string): Promise<FinancingContract | null>;

  public abstract createContract(
    id: string,
    accountId: string,
    body: SaveFinancingContractBody,
    actorId: string,
  ): Promise<void>;

  /** `false` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract updateContract(
    id: string,
    body: SaveFinancingContractBody,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean>;

  public abstract listInstallments(contractId: string): Promise<FinancingInstallment[]>;

  public abstract createInstallment(
    id: string,
    contractId: string,
    body: SaveFinancingInstallmentBody,
    actorId: string,
  ): Promise<void>;

  /** `false` = não existe no contrato. */
  public abstract updateInstallment(
    id: string,
    contractId: string,
    body: SaveFinancingInstallmentBody,
    actorId: string,
  ): Promise<boolean>;

  /** `false` = não existe no contrato. */
  public abstract deleteInstallment(id: string, contractId: string): Promise<boolean>;

  /** Ativas, da mais recente à mais antiga. */
  public abstract listPrepayments(
    contractId: string,
    financingAccountId: string,
  ): Promise<StoredPrepayment[]>;

  public abstract createPrepayment(data: NewPrepayment, actorId: string): Promise<void>;

  /** `false` = não existe (ativa) no contrato. */
  public abstract archivePrepayment(
    id: string,
    contractId: string,
    actorId: string,
  ): Promise<boolean>;

  public abstract findTransaction(id: string): Promise<PaymentTransaction | null>;

  /** Despesas ativas de valor `totalCents` entre as datas, ainda sem parcela ligada. */
  public abstract paymentCandidates(
    totalCents: number,
    fromDate: string,
    toDate: string,
  ): Promise<FinancingPaymentCandidate[]>;
}
