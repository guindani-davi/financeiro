import type { FinancingPaymentCandidate, FinancingSummary } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  CreateFinancingPrepaymentBodyDTO,
  PaymentCandidatesQueryDTO,
  SaveFinancingContractBodyDTO,
  SaveFinancingInstallmentBodyDTO,
} from '../dtos/financing.dtos.js';

export abstract class IFinancingController {
  public abstract summary(accountId: string): Promise<FinancingSummary>;

  public abstract saveContract(
    accountId: string,
    body: SaveFinancingContractBodyDTO,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract createInstallment(
    accountId: string,
    body: SaveFinancingInstallmentBodyDTO,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract updateInstallment(
    accountId: string,
    installmentId: string,
    body: SaveFinancingInstallmentBodyDTO,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract deleteInstallment(
    accountId: string,
    installmentId: string,
  ): Promise<FinancingSummary>;

  public abstract createPrepayment(
    accountId: string,
    body: CreateFinancingPrepaymentBodyDTO,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract archivePrepayment(
    accountId: string,
    prepaymentId: string,
    context: RequestContext,
  ): Promise<FinancingSummary>;

  public abstract paymentCandidates(
    accountId: string,
    query: PaymentCandidatesQueryDTO,
    context: RequestContext,
  ): Promise<FinancingPaymentCandidate[]>;
}
