import {
  addMonthsToDate,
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
import { ICardsService } from '../../../cards/services/i.cards.service.js';
import { IClock } from '../../../clock/i.clock.js';
import type { EnvironmentVariables } from '../../../common/config/environment-variables.js';
import { addDaysTo, todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { IEmailService } from '../../../email/i.email.service.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IInvestmentsService } from '../../../investments/services/i.investments.service.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import {
  CARD_BILL_DAYS_BEFORE,
  notificationDrafts,
  snapshotKey,
} from '../../policies/notification-rules.js';
import { INotificationsRepository } from '../../repositories/i.notifications.repository.js';
import {
  type DailyNotificationsResult,
  INotificationsService,
} from '../i.notifications.service.js';

/** Até onde olhar as contas da casa (a antecedência máxima do lembrete é 30 dias). */
const BILLS_HORIZON_DAYS = 30;
/** Um e-mail que falhou é tentado de novo nos dias seguintes, até este limite. */
const EMAIL_RETRY_DAYS = 3;
const LIST_LIMIT = 50;
/** Até que dia do mês seguinte o aviso de retrato do mês anterior continua aberto. */
const SNAPSHOT_GRACE_DAYS = 5;

@Injectable()
export class NotificationsService extends INotificationsService {
  private readonly logger = new Logger('Avisos');
  private readonly repository: INotificationsRepository;
  private readonly usersService: IUsersService;
  private readonly emailService: IEmailService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;
  private readonly cardsService: ICardsService;
  private readonly investmentsService: IInvestmentsService;
  private readonly appUrl: string;

  public constructor(
    repository: INotificationsRepository,
    usersService: IUsersService,
    emailService: IEmailService,
    idGenerator: IIdGenerator,
    clock: IClock,
    config: ConfigService<EnvironmentVariables, true>,
    cardsService: ICardsService,
    investmentsService: IInvestmentsService,
  ) {
    super();
    this.investmentsService = investmentsService;
    this.repository = repository;
    this.usersService = usersService;
    this.emailService = emailService;
    this.idGenerator = idGenerator;
    this.clock = clock;
    this.cardsService = cardsService;
    this.appUrl = config.get('APP_URL', { infer: true });
  }

  public async runDaily(): Promise<DailyNotificationsResult> {
    const now = this.clock.now();
    const at = now.toISOString();
    const today = todayInSaoPaulo(now);

    const month = `${today.slice(0, 7)}-01`;
    const previousMonth = addMonthsToDate(month, -1);
    const [bills, cardBills, users, missingSnapshots, missingBefore] = await Promise.all([
      this.repository.openBills(addDaysTo(today, BILLS_HORIZON_DAYS)),
      this.cardsService.openBillsDue(today, addDaysTo(today, CARD_BILL_DAYS_BEFORE)).then((due) =>
        due.map((bill) => ({
          billId: `${bill.accountId}:${bill.referenceMonth}`,
          accountId: bill.accountId,
          accountName: bill.accountName,
          ownerId: bill.ownerId,
          dueDate: bill.dueDate,
          periodStart: bill.periodStart,
          periodEnd: bill.periodEnd,
          openCents: bill.totalCents - bill.paidCents,
        })),
      ),
      this.usersService.listActiveSafe(),
      this.investmentsService.missingSnapshots(month),
      // O aviso do mês anterior fica até o dia 5 (o retrato pode ser registrado no começo do mês).
      Number(today.slice(8, 10)) <= SNAPSHOT_GRACE_DAYS
        ? this.investmentsService.missingSnapshots(previousMonth)
        : Promise.resolve([]),
    ]);

    const drafts = notificationDrafts({
      today,
      userIds: users.map((user) => user.id),
      bills,
      cardBills,
      missingSnapshots,
    });
    const notificationsCreated = await this.repository.insert(
      drafts.map((draft) => ({ ...draft, id: this.idGenerator.generate() })),
      at,
    );

    // O assunto se resolveu (paga, informada, passou do prazo): sai dos não lidos.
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
        [
          NotificationType.INVESTMENT_SNAPSHOT_MISSING,
          new Set([
            ...missingSnapshots.map((box) => snapshotKey(box.accountId, month)),
            ...missingBefore.map((box) => snapshotKey(box.accountId, previousMonth)),
          ]),
        ],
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
