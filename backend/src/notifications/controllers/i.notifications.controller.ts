import type { NotificationList, NotificationPreference } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { SaveNotificationPreferencesBodyDTO } from '../dtos/notification.dtos.js';

export abstract class INotificationsController {
  public abstract list(context: RequestContext): Promise<NotificationList>;

  public abstract markRead(id: string, context: RequestContext): Promise<void>;

  public abstract markAllRead(context: RequestContext): Promise<void>;

  public abstract preferences(context: RequestContext): Promise<NotificationPreference[]>;

  public abstract savePreferences(
    body: SaveNotificationPreferencesBodyDTO,
    context: RequestContext,
  ): Promise<NotificationPreference[]>;
}
