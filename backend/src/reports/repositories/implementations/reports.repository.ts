import type { CategoryKind } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type { ReportRow } from '../../policies/period-report.js';
import { IReportsRepository } from '../i.reports.repository.js';

const LABELS: EntityLabels = { definite: 'o relatório', indefinite: 'um relatório' };

@Injectable()
export class ReportsRepository extends IReportsRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async totals(from: string, to: string): Promise<ReportRow[]> {
    const { data, error } = await this.database.client.rpc('get_report_totals', {
      p_from: from,
      p_to: to,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      referenceMonth: row.reference_month,
      kind: row.kind as CategoryKind,
      categoryId: row.category_id,
      categoryName: row.category_name,
      categoryOrder: row.category_order,
      subcategoryId: row.subcategory_id,
      subcategoryName: row.subcategory_name,
      subcategoryOrder: row.subcategory_order,
      isPrivate: row.is_private,
      ownerId: row.owner_id,
      accountId: row.account_id,
      totalCents: row.total_cents,
      benefitCents: row.is_benefit ? row.total_cents : 0,
    }));
  }
}
