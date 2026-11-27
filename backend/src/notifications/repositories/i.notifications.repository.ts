import type { AppNotification, NotificationPreference, NotificationType } from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type {
  NotificationDraft,
  OpenBill,
  OpenCardBill,
  StaleReview,
} from '../policies/notification-rules.js';

/** Aviso ainda não mandado por e-mail, com quem recebe. */
export interface PendingEmail {
  readonly id: string;
  readonly userId: string;
  readonly type: NotificationType;
  readonly title: string;
  readonly body: string;
  readonly link: string;
}

export abstract class INotificationsRepository {
  /** Contas da casa de despesa ainda previstas com vencimento até `dueBy` (inclui atrasadas). */
  public abstract openBills(dueBy: string): Promise<OpenBill[]>;

  /** Faturas fechadas com vencimento entre as datas e ainda com valor em aberto. */
  public abstract openCardBills(fromDate: string, toDate: string): Promise<OpenCardBill[]>;

  /** Importadas a revisar criadas antes de `before`, por dono da conta. */
  public abstract staleReviews(before: string): Promise<StaleReview[]>;

  /** Grava os que ainda não existem (único por pessoa, tipo e referência); devolve quantos. */
  public abstract insert(
    drafts: readonly (NotificationDraft & { readonly id: string })[],
    at: string,
  ): Promise<number>;

  /** Marca como resolvidos os avisos em aberto cujo assunto não está mais na lista de abertos. */
  public abstract resolveMissing(
    open: ReadonlyMap<NotificationType, ReadonlySet<string>>,
    at: string,
  ): Promise<void>;

  public abstract pendingEmails(createdSince: string): Promise<PendingEmail[]>;

  public abstract markEmailed(ids: readonly string[], at: string): Promise<void>;

  public abstract list(userId: string, limit: number): Promise<AppNotification[]>;

  public abstract unreadCount(userId: string): Promise<number>;

  public abstract markRead(userId: string, id: string | null, at: string): Promise<void>;

  /** As salvas de uma pessoa, ou de todos (`null`: a tabela é pequena, uma linha por tipo). */
  public abstract preferences(
    userId: string | null,
  ): Promise<(NotificationPreference & { readonly userId: string })[]>;

  public abstract savePreference(
    id: string,
    userId: string,
    preference: NotificationPreference,
    audit: AuditStamp,
  ): Promise<void>;
}
