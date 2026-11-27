import type { NotificationPreference } from '../models/notification.model.js';

/** As preferências de e-mail de quem pede (um item por tipo). */
export interface SaveNotificationPreferencesBody {
  preferences: NotificationPreference[];
}
