import {
  NOTIFICATION_EMAIL_DEFAULTS,
  type NotificationList,
  type NotificationPreference,
  NotificationType,
  type SafeUser,
  type SaveNotificationPreferencesBody,
} from '@financeiro/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import type { EnvironmentVariables } from '../../../common/config/environment-variables.js';
import { addDaysTo, todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { IEmailService } from '../../../email/i.email.service.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import {
  CARD_BILL_DAYS_BEFORE,
  isoWeek,
  notificationDrafts,
} from '../../policies/notification-rules.js';
import { INotificationsRepository } from '../../repositories/i.notifications.repository.js';
import {
  type DailyNotificationsResult,
  INotificationsService,
} from '../i.notifications.service.js';

/** Até onde olhar as contas da casa (a antecedência máxima do lembrete é 30 dias). */
const BILLS_HORIZON_DAYS = 30;
/** Revisão pendente vira aviso depois de 7 dias. */
const STALE_REVIEW_DAYS = 7;
/** Um e-mail que falhou é tentado de novo nos dias seguintes, até este limite. */
const EMAIL_RETRY_DAYS = 3;
const LIST_LIMIT = 50;

@Injectable()
export class NotificationsService extends INotificationsService {
  private readonly logger = new Logger('Avisos');
  private readonly repository: INotificationsRepository;
  private readonly usersService: IUsersService;
  private readonly emailService: IEmailService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;
  private readonly appUrl: string;

  public constructor(
    repository: INotificationsRepository,
    usersService: IUsersService,
    emailService: IEmailService,
    idGenerator: IIdGenerator,
    clock: IClock,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    super();
    this.repository = repository;
    this.usersService = usersService;
    this.emailService = emailService;
    this.idGenerator = idGenerator;
    this.clock = clock;
    this.appUrl = config.get('APP_URL', { infer: true });
  }

  public async runDaily(): Promise<DailyNotificationsResult> {
    const now = this.clock.now();
    const at = now.toISOString();
    const today = todayInSaoPaulo(now);
    const staleBefore = new Date(now.getTime() - STALE_REVIEW_DAYS * 86_400_000).toISOString();

    const [bills, cardBills, staleReviews, users] = await Promise.all([
      this.repository.openBills(addDaysTo(today, BILLS_HORIZON_DAYS)),
      this.repository.openCardBills(today, addDaysTo(today, CARD_BILL_DAYS_BEFORE)),
      this.repository.staleReviews(staleBefore),
      this.usersService.listActiveSafe(),
    ]);

    const drafts = notificationDrafts({
      today,
      userIds: users.map((user) => user.id),
      bills,
      cardBills,
      staleReviews,
    });
    const notificationsCreated = await this.repository.insert(
      drafts.map((draft) => ({ ...draft, id: this.idGenerator.generate() })),
      at,
    );

    // O assunto se resolveu (paga, informada, passou do prazo, revisada): sai dos não lidos.
    const ids = (list: readonly { occurrenceId: string }[]) =>
      new Set(list.map((bill) => bill.occurrenceId));
    await this.repository.resolveMissing(
      new Map<NotificationType, Set<string>>([
        [NotificationType.COMMITMENT_DUE_SOON, ids(bills.filter((bill) => bill.dueDate >= today))],
        [NotificationType.COMMITMENT_OVERDUE, ids(bills.filter((bill) => bill.dueDate < today))],
        [
          NotificationType.COMMITMENT_INPUT_NEEDED,
          ids(bills.filter((bill) => bill.expectedAmountCents === null)),
        ],
        [
          NotificationType.CARD_BILL_DUE_SOON,
          new Set(cardBills.filter((bill) => bill.openCents > 0).map((bill) => bill.billId)),
        ],
        [NotificationType.REVIEW_PENDING, new Set(staleReviews.length > 0 ? [isoWeek(today)] : [])],
      ]),
      at,
    );

    const emailsSent = await this.sendDigests(users, at);
    return { notificationsCreated, emailsSent };
  }

  public async list(context: RequestContext): Promise<NotificationList> {
    const [items, unreadCount] = await Promise.all([
      this.repository.list(context.userId, LIST_LIMIT),
      this.repository.unreadCount(context.userId),
    ]);
    return { items, unreadCount };
  }

  public markRead(id: string | null, context: RequestContext): Promise<void> {
    return this.repository.markRead(context.userId, id, this.clock.nowIso());
  }

  public async preferences(context: RequestContext): Promise<NotificationPreference[]> {
    const saved = await this.repository.preferences(context.userId);
    return Object.values(NotificationType).map((type) => ({
      type,
      email: saved.find((item) => item.type === type)?.email ?? NOTIFICATION_EMAIL_DEFAULTS[type],
    }));
  }

  public async savePreferences(
    body: SaveNotificationPreferencesBody,
    context: RequestContext,
  ): Promise<NotificationPreference[]> {
    const audit = { at: this.clock.nowIso(), by: context.userId };
    for (const preference of body.preferences) {
      await this.repository.savePreference(
        this.idGenerator.generate(),
        context.userId,
        preference,
        audit,
      );
    }
    return this.preferences(context);
  }

  /** Um e-mail por pessoa, com os avisos novos dos tipos que ela quer por e-mail. */
  private async sendDigests(users: readonly SafeUser[], at: string): Promise<number> {
    const since = new Date(Date.parse(at) - EMAIL_RETRY_DAYS * 86_400_000).toISOString();
    const [pending, preferences] = await Promise.all([
      this.repository.pendingEmails(since),
      this.repository.preferences(null),
    ]);
    const wants = (userId: string, type: NotificationType) =>
      preferences.find((item) => item.userId === userId && item.type === type)?.email ??
      NOTIFICATION_EMAIL_DEFAULTS[type];

    let sent = 0;
    for (const user of users) {
      const items = pending.filter((item) => item.userId === user.id && wants(user.id, item.type));
      if (items.length === 0) continue;
      try {
        await this.emailService.sendNotificationDigest(user, items, this.appUrl);
        await this.repository.markEmailed(
          items.map((item) => item.id),
          at,
        );
        sent += 1;
      } catch (error) {
        // Fica sem emailed_at: o próximo job tenta de novo.
        this.logger.error(`Falha no e-mail-resumo de ${user.id}: ${String(error)}`);
      }
    }
    return sent;
  }
}
