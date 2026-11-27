import {
  type BudgetLine,
  BudgetMode,
  CategoryKind,
  type OccurrenceStatus,
  type UpcomingBill,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { BudgetCategoryInvalidException } from '../../exceptions/budget-category-invalid/budget-category-invalid.exception.js';
import type {
  BudgetOccurrence,
  BudgetOverride,
  BudgetTotalRow,
} from '../../policies/budget-month.js';
import { IBudgetRepository } from '../i.budget.repository.js';

const LABELS: EntityLabels = { definite: 'o orçamento', indefinite: 'um orçamento' };
const FUNCTION_ERRORS = { BUDGET_CATEGORY_INVALID: () => new BudgetCategoryInvalidException() };

@Injectable()
export class BudgetRepository extends IBudgetRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async lines(): Promise<BudgetLine[]> {
    const { data, error } = await this.database.client
      .from('budget_lines')
      .select('category_id, valid_from, amount_cents, emergency_amount_cents')
      .order('valid_from');
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      categoryId: row.category_id,
      validFrom: row.valid_from,
      amountCents: row.amount_cents,
      emergencyAmountCents: row.emergency_amount_cents,
    }));
  }

  public async overrides(referenceMonth: string): Promise<BudgetOverride[]> {
    const { data, error } = await this.database.client
      .from('budget_month_overrides')
      .select('category_id, amount_cents, emergency_amount_cents')
      .eq('reference_month', referenceMonth);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      categoryId: row.category_id,
      amountCents: row.amount_cents,
      emergencyAmountCents: row.emergency_amount_cents,
    }));
  }

  public async mode(referenceMonth: string): Promise<BudgetMode> {
    const { data, error } = await this.database.client
      .from('budget_months')
      .select('mode')
      .eq('reference_month', referenceMonth)
      .maybeSingle();
    if (error) throw toDomainException(error, LABELS);
    return (data?.mode as BudgetMode | undefined) ?? BudgetMode.NORMAL;
  }

  public async monthTotals(referenceMonth: string): Promise<BudgetTotalRow[]> {
    const { data, error } = await this.database.client.rpc('get_month_totals', {
      p_reference_month: referenceMonth,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      kind: row.kind as CategoryKind,
      categoryId: row.category_id,
      categoryName: row.category_name,
      categoryOrder: row.category_order,
      subcategoryId: row.subcategory_id,
      subcategoryName: row.subcategory_name,
      subcategoryOrder: row.subcategory_order,
      isPrivate: row.is_private,
      ownerId: row.owner_id,
      totalCents: row.total_cents,
    }));
  }

  public async unclassifiedExpenseCents(referenceMonth: string): Promise<number> {
    const { data, error } = await this.database.client.rpc('get_unclassified_totals', {
      p_reference_month: referenceMonth,
    });
    if (error) throw toDomainException(error, LABELS);
    return data
      .filter((row) => row.kind === CategoryKind.EXPENSE)
      .reduce((sum, row) => sum + row.total_cents, 0);
  }

  public async occurrences(referenceMonth: string, audit: AuditStamp): Promise<BudgetOccurrence[]> {
    const { error: ensureError } = await this.database.client.rpc('ensure_commitment_occurrences', {
      p_from_month: referenceMonth,
      p_to_month: referenceMonth,
      p_audit: { at: audit.at, by: audit.by },
    });
    if (ensureError) throw toDomainException(ensureError, LABELS);
    const { data, error } = await this.database.client
      .from('commitment_occurrences')
      .select(
        'status, expected_amount_cents, commitments!inner(subcategory_id, kind, is_essential)',
      )
      .eq('reference_month', referenceMonth);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      subcategoryId: row.commitments.subcategory_id,
      kind: row.commitments.kind as CategoryKind,
      status: row.status as OccurrenceStatus,
      expectedAmountCents: row.expected_amount_cents,
      isEssential: row.commitments.is_essential,
    }));
  }

  public async openBillsDueBy(dueBy: string, today: string): Promise<UpcomingBill[]> {
    const { data, error } = await this.database.client
      .from('commitment_occurrences')
      .select('id, due_date, expected_amount_cents, commitments!inner(name, kind)')
      .eq('status', 'expected')
      .eq('commitments.kind', 'expense')
      .lte('due_date', dueBy)
      .order('due_date')
      .limit(20);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      occurrenceId: row.id,
      name: row.commitments.name,
      dueDate: row.due_date,
      expectedAmountCents: row.expected_amount_cents,
      isOverdue: row.due_date < today,
    }));
  }

  public async saveLine(id: string, line: BudgetLine, audit: AuditStamp): Promise<void> {
    // Sem upsert: id e created_* não podem mudar (04, seção 6.3).
    const { data: updated, error: updateError } = await this.database.client
      .from('budget_lines')
      .update({
        amount_cents: line.amountCents,
        emergency_amount_cents: line.emergencyAmountCents,
        updated_at: audit.at,
        updated_by: audit.by,
      })
      .eq('category_id', line.categoryId)
      .eq('valid_from', line.validFrom)
      .select('id');
    if (updateError) throw toDomainException(updateError, LABELS, FUNCTION_ERRORS);
    if (updated.length > 0) return;
    const { error } = await this.database.client.from('budget_lines').insert({
      id,
      category_id: line.categoryId,
      valid_from: line.validFrom,
      amount_cents: line.amountCents,
      emergency_amount_cents: line.emergencyAmountCents,
      ...this.created(audit),
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
  }

  public async saveOverride(
    id: string,
    referenceMonth: string,
    override: BudgetOverride,
    audit: AuditStamp,
  ): Promise<void> {
    const { data: updated, error: updateError } = await this.database.client
      .from('budget_month_overrides')
      .update({
        amount_cents: override.amountCents,
        emergency_amount_cents: override.emergencyAmountCents,
        updated_at: audit.at,
        updated_by: audit.by,
      })
      .eq('reference_month', referenceMonth)
      .eq('category_id', override.categoryId)
      .select('id');
    if (updateError) throw toDomainException(updateError, LABELS, FUNCTION_ERRORS);
    if (updated.length > 0) return;
    const { error } = await this.database.client.from('budget_month_overrides').insert({
      id,
      reference_month: referenceMonth,
      category_id: override.categoryId,
      amount_cents: override.amountCents,
      emergency_amount_cents: override.emergencyAmountCents,
      ...this.created(audit),
    });
    if (error) throw toDomainException(error, LABELS, FUNCTION_ERRORS);
  }

  public async deleteOverride(referenceMonth: string, categoryId: string): Promise<void> {
    const { error } = await this.database.client
      .from('budget_month_overrides')
      .delete()
      .eq('reference_month', referenceMonth)
      .eq('category_id', categoryId);
    if (error) throw toDomainException(error, LABELS);
  }

  public async setMode(
    id: string,
    referenceMonth: string,
    mode: BudgetMode,
    audit: AuditStamp,
  ): Promise<void> {
    const { data: updated, error: updateError } = await this.database.client
      .from('budget_months')
      .update({ mode, updated_at: audit.at, updated_by: audit.by })
      .eq('reference_month', referenceMonth)
      .select('id');
    if (updateError) throw toDomainException(updateError, LABELS);
    if (updated.length > 0) return;
    const { error } = await this.database.client
      .from('budget_months')
      .insert({ id, reference_month: referenceMonth, mode, ...this.created(audit) });
    if (error) throw toDomainException(error, LABELS);
  }

  private created(audit: AuditStamp) {
    return {
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }
}
