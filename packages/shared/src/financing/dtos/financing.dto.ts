import type {
  FinancingContract,
  FinancingInstallment,
  FinancingPrepayment,
} from '../models/financing.model.js';

/** Cadastrar ou corrigir o contrato (UC-55). */
export interface SaveFinancingContractBody {
  principalCents: FinancingContract['principalCents'];
  contractDate: FinancingContract['contractDate'];
  annualRateBp: FinancingContract['annualRateBp'];
  termMonths: FinancingContract['termMonths'];
  initialBalanceCents: FinancingContract['initialBalanceCents'];
  firstInstallmentNumber: FinancingContract['firstInstallmentNumber'];
  firstDueDate: FinancingContract['firstDueDate'];
  /** Ausente na criação. */
  updatedAt?: FinancingContract['updatedAt'];
}

/** Lançar ou corrigir uma parcela do boleto (UC-56). */
export interface SaveFinancingInstallmentBody {
  number: FinancingInstallment['number'];
  dueDate: FinancingInstallment['dueDate'];
  totalCents: FinancingInstallment['totalCents'];
  amortizationCents: FinancingInstallment['amortizationCents'];
  interestCents: FinancingInstallment['interestCents'];
  insuranceCents: FinancingInstallment['insuranceCents'];
  feesCents: FinancingInstallment['feesCents'];
  paidOn: FinancingInstallment['paidOn'];
  transactionId: FinancingInstallment['transactionId'];
}

/** Amortização extra: lança também a transferência da conta corrente (UC-56). */
export interface CreateFinancingPrepaymentBody {
  prepaidOn: FinancingPrepayment['prepaidOn'];
  amountCents: FinancingPrepayment['amountCents'];
  mode: FinancingPrepayment['mode'];
  reportedBalanceCents: FinancingPrepayment['reportedBalanceCents'];
  counterpartAccountId: string;
}
