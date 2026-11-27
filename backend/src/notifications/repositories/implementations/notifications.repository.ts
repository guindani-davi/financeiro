import type { AppNotification, NotificationPreference, NotificationType } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { PostgrestError } from '@supabase/supabase-js';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import type {
  NotificationDraft,
  OpenBill,
  OpenCardBill,
  StaleReview,
} from '../../policies/notification-rules.js';
import { INotificationsRepository, type PendingEmail } from '../i.notifications.repository.js';

const LABELS: EntityLabels = { definite: 'o aviso', indefinite: 'um aviso' };
const PAGE_SIZE = 1000;
const ID_CHUNK = 100;

@Injectable()
export class NotificationsRepository extends INotificationsRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async openBills(dueBy: string): Promise<OpenBill[]> {
    const { data, error } = await this.database.client
      .from('commitment_occurrences')
      .select(
        'id, due_date, expected_amount_cents, commitments!inner(name, kind, payer_id, reminder_days_before)',
      )
      .eq('status', 'expected')
      .eq('commitments.kind', 'expense')
      .lte('due_date', dueBy);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      occurrenceId: row.id,
      name: row.commitments.name,
      dueDate: row.due_date,
      expectedAmountCents: row.expected_amount_cents,
      payerId: row.commitments.payer_id,
      reminderDaysBefore: row.commitments.reminder_days_before,
    }));
  }

  public async openCardBills(fromDate: string, toDate: string): Promise<OpenCardBill[]> {
    const { data, error } = await this.database.client
      .from('card_bills')
      .select(
        'id, account_id, due_date, total_cents, paid_cents, accounts!inner(nickname, owner_id)',
      )
      .gte('due_date', fromDate)
      .lte('due_date', toDate);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      billId: row.id,
      accountId: row.account_id,
      accountName: row.accounts.nickname,
      ownerId: row.accounts.owner_id,
      dueDate: row.due_date,
      openCents: Math.max(0, row.total_cents - row.paid_cents),
    }));
  }

  public async staleReviews(before: string): Promise<StaleReview[]> {
    const { data, error } = await this.database.client
      .from('transactions')
      .select('id, accounts!inner(owner_id)')
      .eq('source', 'open_finance')
      .eq('review_status', 'pending')
      .neq('bank_status', 'canceled')
      .is('archived_at', null)
      .lt('created_at', before)
      .not('accounts.owner_id', 'is', null)
      .limit(5000);
    if (error) throw toDomainException(error, LABELS);
    const counts = new Map<string, number>();
    for (const row of data) {
      const owner = row.accounts.owner_id!;
      counts.set(owner, (counts.get(owner) ?? 0) + 1);
    }
    return [...counts.entries()].map(([ownerId, count]) => ({ ownerId, count }));
  }

  public async insert(
    drafts: readonly (NotificationDraft & { readonly id: string })[],
    at: string,
  ): Promise<number> {
    if (drafts.length === 0) return 0;
    const { data, error } = await this.database.client
      .from('notifications')
      .upsert(
        drafts.map((draft) => ({
          id: draft.id,
          user_id: draft.userId,
          type: draft.type,
          reference_key: draft.referenceKey,
          title: draft.title,
          body: draft.body,
          link: draft.link,
          created_at: at,
        })),
        { onConflict: 'user_id,type,reference_key', ignoreDuplicates: true },
      )
      .select('id');
    if (error) throw toDomainException(error, LABELS);
    return data.length;
  }

  public async resolveMissing(
    open: ReadonlyMap<NotificationType, ReadonlySet<string>>,
    at: string,
  ): Promise<void> {
    for (const [type, keys] of open) {
      const rows = await this.allPages((from, to) =>
        this.database.client
          .from('notifications')
          .select('id, reference_key')
          .eq('type', type)
          .is('resolved_at', null)
          .order('id')
          .range(from, to),
      );
      const ids = rows.filter((row) => !keys.has(row.reference_key)).map((row) => row.id);
      await this.updateInChunks(ids, { resolved_at: at });
    }
  }

  public async pendingEmails(createdSince: string): Promise<PendingEmail[]> {
    const data = await this.allPages((from, to) =>
      this.database.client
        .from('notifications')
        .select('id, user_id, type, title, body, link')
        .is('emailed_at', null)
        .is('resolved_at', null)
        .is('read_at', null)
        .gte('created_at', createdSince)
        .order('created_at')
        .order('id')
        .range(from, to),
    );
    return data.map((row) => ({
      id: row.id,
      userId: row.user_id,
      type: row.type as NotificationType,
      title: row.title,
      body: row.body,
      link: row.link,
    }));
  }

  public markEmailed(ids: readonly string[], at: string): Promise<void> {
    return this.updateInChunks(ids, { emailed_at: at });
  }

  /** Lê todas as páginas (o PostgREST devolve no máximo 1.000 linhas por pedido). */
  private async allPages<T>(
    page: (
      from: number,
      to: number,
    ) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
  ): Promise<T[]> {
    const all: T[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await page(from, from + PAGE_SIZE - 1);
      if (error) throw toDomainException(error, LABELS);
      all.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) return all;
    }
  }

  /** `in(id, …)` em lotes, para a URL não passar do limite. */
  private async updateInChunks(
    ids: readonly string[],
    changes: { resolved_at?: string; emailed_at?: string },
  ): Promise<void> {
    for (let start = 0; start < ids.length; start += ID_CHUNK) {
      const { error } = await this.database.client
        .from('notifications')
        .update(changes)
        .in('id', ids.slice(start, start + ID_CHUNK));
      if (error) throw toDomainException(error, LABELS);
    }
  }

  public async list(userId: string, limit: number): Promise<AppNotification[]> {
    const { data, error } = await this.database.client
      .from('notifications')
      .select('id, type, title, body, link, created_at, read_at, resolved_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      id: row.id,
      type: row.type as NotificationType,
      title: row.title,
      body: row.body,
      link: row.link,
      createdAt: row.created_at,
      readAt: row.read_at,
      resolvedAt: row.resolved_at,
    }));
  }

  public async unreadCount(userId: string): Promise<number> {
    const { count, error } = await this.database.client
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null)
      .is('resolved_at', null);
    if (error) throw toDomainException(error, LABELS);
    return count ?? 0;
  }

  public async markRead(userId: string, id: string | null, at: string): Promise<void> {
    let query = this.database.client
      .from('notifications')
      .update({ read_at: at })
      .eq('user_id', userId)
      .is('read_at', null);
    if (id !== null) query = query.eq('id', id);
    const { error } = await query;
    if (error) throw toDomainException(error, LABELS);
  }

  public async preferences(
    userId: string | null,
  ): Promise<(NotificationPreference & { readonly userId: string })[]> {
    let query = this.database.client
      .from('notification_preferences')
      .select('user_id, type, email');
    if (userId !== null) query = query.eq('user_id', userId);
    const { data, error } = await query;
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      userId: row.user_id,
      type: row.type as NotificationType,
      email: row.email,
    }));
  }

  public async savePreference(
    id: string,
    userId: string,
    preference: NotificationPreference,
    audit: AuditStamp,
  ): Promise<void> {
    // Sem upsert: id e created_* não podem mudar (04, seção 6.3).
    const { data: updated, error: updateError } = await this.database.client
      .from('notification_preferences')
      .update({ email: preference.email, updated_at: audit.at, updated_by: audit.by })
      .eq('user_id', userId)
      .eq('type', preference.type)
      .select('id');
    if (updateError) throw toDomainException(updateError, LABELS);
    if (updated.length > 0) return;
    const { error } = await this.database.client.from('notification_preferences').insert({
      id,
      user_id: userId,
      type: preference.type,
      email: preference.email,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    });
    if (error) throw toDomainException(error, LABELS);
  }
}
