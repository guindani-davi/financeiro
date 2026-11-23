import type { CardBill } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { ICardsRepository, type InstallmentRow } from '../i.cards.repository.js';

const LABELS: EntityLabels = { definite: 'a fatura', indefinite: 'uma fatura' };

@Injectable()
export class CardsRepository extends ICardsRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async listBills(accountId: string, limit: number): Promise<Omit<CardBill, 'status'>[]> {
    const { data, error } = await this.database.client
      .from('card_bills')
      .select('*')
      .eq('account_id', accountId)
      .order('due_date', { ascending: false })
      .limit(limit);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      id: row.id,
      referenceMonth: row.reference_month,
      closingDate: row.closing_date,
      dueDate: row.due_date,
      totalCents: row.total_cents,
      minimumPaymentCents: row.minimum_payment_cents,
      paidCents: row.paid_cents,
    }));
  }

  public async listInstallments(accountId: string): Promise<InstallmentRow[]> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select(
        'description, purchase_date, transaction_date, installment_number, installment_count, amount_cents',
      )
      .eq('account_id', accountId)
      .not('installment_count', 'is', null)
      .neq('bank_status', 'canceled')
      .is('archived_at', null);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      description: row.description,
      purchaseDate: row.purchase_date,
      transactionDate: row.transaction_date,
      installmentNumber: row.installment_number!,
      installmentCount: row.installment_count!,
      amountCents: row.amount_cents,
    }));
  }
}
