import type {
  CreateFinancingPrepaymentBody,
  FinancingPaymentCandidate,
  FinancingSummary,
  SaveFinancingContractBody,
  SaveFinancingInstallmentBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/**
 * Financiamento (UC-55, UC-56), lançado à mão: contrato, parcelas do boleto, amortizações
 * extras, saldo devedor (G33) e projeção SAC. Conta do casal: os dois lançam.
 */
export abstract class IFinancingService {
  /** Lança `ValidationFailedException` se a conta não é de financiamento. */
  public abstract summary(accountId: string): Promise<FinancingSummary>;

  /** Cria ou corrige o contrato (na correção, com `updatedAt`). */
  public abstract saveContract(
    accountId: string,
    body: SaveFinancingContractBody,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract createInstallment(
    accountId: string,
    body: SaveFinancingInstallmentBody,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract updateInstallment(
    accountId: string,
    installmentId: string,
    body: SaveFinancingInstallmentBody,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract deleteInstallment(
    accountId: string,
    installmentId: string,
  ): Promise<FinancingSummary>;

  /** Lança também a transferência da conta corrente para a conta do financiamento (G34). */
  public abstract createPrepayment(
    accountId: string,
    body: CreateFinancingPrepaymentBody,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  /** Arquiva a amortização extra e a transferência. */
  public abstract archivePrepayment(
    accountId: string,
    prepaymentId: string,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  /**
   * Despesas de mesmo valor até 15 dias do vencimento, ainda sem parcela ligada. Só as que quem
   * vê pode ver inteiras: nada da mesada do outro (P2).
   */
  public abstract paymentCandidates(
    accountId: string,
    dueDate: string,
    totalCents: number,
    context: RequestContext,
  ): Promise<FinancingPaymentCandidate[]>;
}
