import {
  type FinancingContract,
  type FinancingInstallment,
  type FinancingPaymentCandidate,
  FinancingPrepaymentMode,
  type SaveFinancingContractBody,
  type SaveFinancingInstallmentBody,
  TransactionType,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IClock } from '../../../clock/i.clock.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { Json, Tables } from '../../../database/types.js';
import {
  IFinancingRepository,
  type NewPrepayment,
  type PaymentTransaction,
  type StoredPrepayment,
} from '../i.financing.repository.js';

const CONTRACT: EntityLabels = { definite: 'o contrato', indefinite: 'um contrato nesta conta' };
const INSTALLMENT: EntityLabels = {
  definite: 'a parcela',
  indefinite: 'uma parcela com esse número (ou ligada a essa despesa)',
};
const PREPAYMENT: EntityLabels = { definite: 'a amortização extra', indefinite: 'uma amortização' };

@Injectable()
export class FinancingRepository extends IFinancingRepository {
  private readonly database: IDatabaseClient;
  private readonly clock: IClock;

  public constructor(database: IDatabaseClient, clock: IClock) {
    super();
    this.database = database;
    this.clock = clock;
  }

  public async findContract(accountId: string): Promise<FinancingContract | null> {
    const { data, error } = await this.database.client
      .from('financing_contracts')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle();
    if (error) throw toDomainException(error, CONTRACT);
    return data ? toContract(data) : null;
  }

  public async createContract(
    id: string,
    accountId: string,
    body: SaveFinancingContractBody,
    actorId: string,
  ): Promise<void> {
    const at = this.clock.nowIso();
    const { error } = await this.database.client.from('financing_contracts').insert({
      id,
      account_id: accountId,
      ...contractColumns(body),
      created_at: at,
      created_by: actorId,
      updated_at: at,
      updated_by: actorId,
    });
    if (error) throw toDomainException(error, CONTRACT);
  }

  public async updateContract(
    id: string,
    body: SaveFinancingContractBody,
    expectedUpdatedAt: string,
    actorId: string,
  ): Promise<boolean> {
    const { data, error } = await this.database.client
      .from('financing_contracts')
      .update({ ...contractColumns(body), updated_at: this.clock.nowIso(), updated_by: actorId })
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select('id');
    if (error) throw toDomainException(error, CONTRACT);
    return data.length === 1;
  }

  public async listInstallments(contractId: string): Promise<FinancingInstallment[]> {
    const { data, error } = await this.database.client
      .from('financing_installments')
      .select('*')
      .eq('contract_id', contractId)
      .order('number', { ascending: false });
    if (error) throw toDomainException(error, INSTALLMENT);
    return data.map(toInstallment);
  }

  public async createInstallment(
    id: string,
    contractId: string,
    body: SaveFinancingInstallmentBody,
    actorId: string,
  ): Promise<void> {
    const at = this.clock.nowIso();
    const { error } = await this.database.client.from('financing_installments').insert({
      id,
      contract_id: contractId,
      ...installmentColumns(body),
      created_at: at,
      created_by: actorId,
      updated_at: at,
      updated_by: actorId,
    });
    if (error) throw toDomainException(error, INSTALLMENT);
  }

  public async updateInstallment(
    id: string,
    contractId: string,
    body: SaveFinancingInstallmentBody,
    actorId: string,
  ): Promise<boolean> {
    const { data, error } = await this.database.client
      .from('financing_installments')
      .update({
        ...installmentColumns(body),
        updated_at: this.clock.nowIso(),
        updated_by: actorId,
      })
      .eq('id', id)
      .eq('contract_id', contractId)
      .select('id');
    if (error) throw toDomainException(error, INSTALLMENT);
    return data.length === 1;
  }

  public async deleteInstallment(id: string, contractId: string): Promise<boolean> {
    const { data, error } = await this.database.client
      .from('financing_installments')
      .delete()
      .eq('id', id)
      .eq('contract_id', contractId)
      .select('id');
    if (error) throw toDomainException(error, INSTALLMENT);
    return data.length === 1;
  }

  public async listPrepayments(
    contractId: string,
    financingAccountId: string,
  ): Promise<StoredPrepayment[]> {
    const { data, error } = await this.database.client
      .from('financing_prepayments')
      .select('*')
      .eq('contract_id', contractId)
      .is('archived_at', null)
      .order('prepaid_on', { ascending: false });
    if (error) throw toDomainException(error, PREPAYMENT);

    const transferIds = data.flatMap((row) => (row.transfer_id ? [row.transfer_id] : []));
    const counterparts = new Map<string, string>();
    if (transferIds.length > 0) {
      const { data: legs, error: legsError } = await this.database.client
        .from('transactions')
        .select('transfer_id, account_id')
        .in('transfer_id', transferIds)
        .neq('account_id', financingAccountId);
      if (legsError) throw toDomainException(legsError, PREPAYMENT);
      for (const leg of legs) {
        if (leg.transfer_id) counterparts.set(leg.transfer_id, leg.account_id);
      }
    }
    return data.map((row) => ({
      id: row.id,
      prepaidOn: row.prepaid_on,
      amountCents: row.amount_cents,
      mode: row.mode as FinancingPrepaymentMode,
      reportedBalanceCents: row.reported_balance_cents,
      counterpartAccountId: row.transfer_id ? (counterparts.get(row.transfer_id) ?? null) : null,
    }));
  }

  public async createPrepayment(data: NewPrepayment, actorId: string): Promise<void> {
    const at = this.clock.nowIso();
    const stamp = { created_at: at, created_by: actorId, updated_at: at, updated_by: actorId };
    const leg = {
      type: TransactionType.TRANSFER,
      transfer_id: data.transferId,
      transaction_date: data.prepaidOn,
      reference_month: `${data.prepaidOn.slice(0, 7)}-01`,
      description: data.description,
      original_description: data.description,
      ...stamp,
    };
    const { error } = await this.database.client.rpc('create_financing_prepayment', {
      p_prepayment: {
        id: data.id,
        contract_id: data.contractId,
        prepaid_on: data.prepaidOn,
        amount_cents: data.amountCents,
        mode: data.mode,
        reported_balance_cents: data.reportedBalanceCents,
        transfer_id: data.transferId,
        ...stamp,
      } as Json,
      p_outgoing: {
        ...leg,
        id: data.outgoingId,
        account_id: data.fromAccountId,
        amount_cents: -data.amountCents,
      } as Json,
      p_incoming: {
        ...leg,
        id: data.incomingId,
        account_id: data.toAccountId,
        amount_cents: data.amountCents,
      } as Json,
    });
    if (error) throw toDomainException(error, PREPAYMENT);
  }

  public async archivePrepayment(
    id: string,
    contractId: string,
    actorId: string,
  ): Promise<boolean> {
    const { data: found, error: findError } = await this.database.client
      .from('financing_prepayments')
      .select('id')
      .eq('id', id)
      .eq('contract_id', contractId)
      .is('archived_at', null);
    if (findError) throw toDomainException(findError, PREPAYMENT);
    if (found.length === 0) return false;
    const { error } = await this.database.client.rpc('archive_financing_prepayment', {
      p_id: id,
      p_at: this.clock.nowIso(),
      p_by: actorId,
    });
    if (error) throw toDomainException(error, PREPAYMENT);
    return true;
  }

  public async findTransaction(id: string): Promise<PaymentTransaction | null> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select('id, type, archived_at')
      .eq('id', id)
      .maybeSingle();
    if (error) throw toDomainException(error, INSTALLMENT);
    return data ? { id: data.id, type: data.type, archived: data.archived_at !== null } : null;
  }

  public async paymentCandidates(
    totalCents: number,
    fromDate: string,
    toDate: string,
  ): Promise<FinancingPaymentCandidate[]> {
    const [{ data, error }, { data: linked, error: linkedError }] = await Promise.all([
      this.database.client
        .from('transactions')
        .select('id, transaction_date, amount_cents, description')
        .eq('type', 'expense')
        .eq('amount_cents', -totalCents)
        .is('archived_at', null)
        .gte('transaction_date', fromDate)
        .lte('transaction_date', toDate)
        .order('transaction_date'),
      this.database.client
        .from('financing_installments')
        .select('transaction_id')
        .not('transaction_id', 'is', null),
    ]);
    if (error) throw toDomainException(error, INSTALLMENT);
    if (linkedError) throw toDomainException(linkedError, INSTALLMENT);
    const used = new Set(linked.map((row) => row.transaction_id));
    return data
      .filter((row) => !used.has(row.id))
      .map((row) => ({
        transactionId: row.id,
        transactionDate: row.transaction_date,
        amountCents: -row.amount_cents,
        description: row.description,
      }));
  }
}

function toContract(row: Tables<'financing_contracts'>): FinancingContract {
  return {
    id: row.id,
    accountId: row.account_id,
    principalCents: row.principal_cents,
    contractDate: row.contract_date,
    annualRateBp: row.annual_rate_bp,
    termMonths: row.term_months,
    initialBalanceCents: row.initial_balance_cents,
    firstInstallmentNumber: row.first_installment_number,
    firstDueDate: row.first_due_date,
    updatedAt: row.updated_at,
  };
}

function toInstallment(row: Tables<'financing_installments'>): FinancingInstallment {
  return {
    id: row.id,
    number: row.number,
    dueDate: row.due_date,
    totalCents: row.total_cents,
    amortizationCents: row.amortization_cents,
    interestCents: row.interest_cents,
    insuranceCents: row.insurance_cents,
    feesCents: row.fees_cents,
    paidOn: row.paid_on,
    transactionId: row.transaction_id,
  };
}

function contractColumns(body: SaveFinancingContractBody) {
  return {
    principal_cents: body.principalCents,
    contract_date: body.contractDate,
    annual_rate_bp: body.annualRateBp,
    term_months: body.termMonths,
    initial_balance_cents: body.initialBalanceCents,
    first_installment_number: body.firstInstallmentNumber,
    first_due_date: body.firstDueDate,
  };
}

function installmentColumns(body: SaveFinancingInstallmentBody) {
  return {
    number: body.number,
    due_date: body.dueDate,
    total_cents: body.totalCents,
    amortization_cents: body.amortizationCents,
    interest_cents: body.interestCents,
    insurance_cents: body.insuranceCents,
    fees_cents: body.feesCents,
    paid_on: body.paidOn,
    transaction_id: body.transactionId,
  };
}
