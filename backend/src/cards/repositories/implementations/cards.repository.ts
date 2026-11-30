import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { type CardMonthRow, ICardsRepository, type InstallmentRow } from '../i.cards.repository.js';

const LABELS: EntityLabels = { definite: 'a fatura', indefinite: 'uma fatura' };

@Injectable()
export class CardsRepository extends ICardsRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async months(accountId: string): Promise<CardMonthRow[]> {
    const { data, error } = await this.database.client.rpc('get_card_months', {
      p_account_id: accountId,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      referenceMonth: row.reference_month,
      chargesCents: row.charges_cents,
      paymentsCents: row.payments_cents,
    }));
  }

  public async listInstallments(accountId: string): Promise<InstallmentRow[]> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select(
        'description, purchase_date, reference_month, installment_number, installment_count, amount_cents',
      )
      .eq('account_id', accountId)
      .not('installment_count', 'is', null)
      .is('archived_at', null);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      description: row.description,
      purchaseDate: row.purchase_date ?? row.reference_month,
      referenceMonth: row.reference_month,
      installmentNumber: row.installment_number!,
      installmentCount: row.installment_count!,
      amountCents: row.amount_cents,
    }));
  }
}
