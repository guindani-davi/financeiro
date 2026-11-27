import { inject, Injectable } from '@angular/core';
import type {
  NotificationList,
  NotificationPreference,
  SaveNotificationPreferencesBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';
import { ApiClient } from '../../../core/http/api-client';

/** Rotas /api/notifications (UC-38). */
@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly api = inject(ApiClient);

  public list(): Observable<NotificationList> {
    return this.api.get<NotificationList>('/notifications');
  }

  public markRead(id: string): Observable<void> {
    return this.api.postWithoutContent(`/notifications/${id}/read`);
  }

  public markAllRead(): Observable<void> {
    return this.api.postWithoutContent('/notifications/read-all');
  }

  public preferences(): Observable<NotificationPreference[]> {
    return this.api.get<NotificationPreference[]>('/notifications/preferences');
  }

  public savePreferences(
    body: SaveNotificationPreferencesBody,
  ): Observable<NotificationPreference[]> {
    return this.api.put<NotificationPreference[]>('/notifications/preferences', body);
  }
}
