import type { CategoryKind } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import {
  IDashboardRepository,
  type KindedMonthTotalRow,
  type MonthReceivablesRow,
} from '../i.dashboard.repository.js';
import { mergeBenefitRows } from '../../../transactions/policies/allowance-privacy.policy.js';

const LABELS: EntityLabels = { definite: 'o painel', indefinite: 'um painel' };

@Injectable()
export class DashboardRepository extends IDashboardRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async monthTotals(referenceMonth: string): Promise<KindedMonthTotalRow[]> {
    const { data, error } = await this.database.client.rpc('get_month_totals', {
      p_reference_month: referenceMonth,
    });
    if (error) throw toDomainException(error, LABELS);
    return mergeBenefitRows(
      data.map((row) => ({
        kind: row.kind as CategoryKind,
        categoryId: row.category_id,
        categoryName: row.category_name,
        categoryOrder: row.category_order,
        subcategoryId: row.subcategory_id,
        subcategoryName: row.subcategory_name,
        subcategoryOrder: row.subcategory_order,
        isPrivate: row.is_private,
        ownerId: row.owner_id,
        isBenefit: row.is_benefit,
        totalCents: row.total_cents,
      })),
    );
  }

  public async monthReceivables(referenceMonth: string): Promise<MonthReceivablesRow> {
    const { data, error } = await this.database.client.rpc('get_month_receivables', {
      p_reference_month: referenceMonth,
    });
    if (error) throw toDomainException(error, LABELS);
    const row = data[0];
    return {
      monthOpenCents: row?.month_open_cents ?? 0,
      overdueOpenCents: row?.overdue_open_cents ?? 0,
    };
  }
}
