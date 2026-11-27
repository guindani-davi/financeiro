import type {
  NotificationList,
  NotificationPreference,
  SaveNotificationPreferencesBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export interface DailyNotificationsResult {
  readonly notificationsCreated: number;
  readonly emailsSent: number;
}

/** Avisos (UC-38): gerados pelo job diário, lidos na central, resumidos por e-mail. */
export abstract class INotificationsService {
  /** Gera os avisos do dia, resolve os que perderam o assunto e manda os e-mails-resumo. */
  public abstract runDaily(): Promise<DailyNotificationsResult>;

  /** Os 50 mais recentes de quem pede e quantos estão em aberto. */
  public abstract list(context: RequestContext): Promise<NotificationList>;

  /** `id` null = todos. */
  public abstract markRead(id: string | null, context: RequestContext): Promise<void>;

  /** Uma por tipo, com o padrão quando a pessoa não escolheu. */
  public abstract preferences(context: RequestContext): Promise<NotificationPreference[]>;

  public abstract savePreferences(
    body: SaveNotificationPreferencesBody,
    context: RequestContext,
  ): Promise<NotificationPreference[]>;
}
