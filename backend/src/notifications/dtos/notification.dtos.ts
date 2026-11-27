import {
  type NotificationPreference,
  NotificationType,
  type SaveNotificationPreferencesBody,
} from '@financeiro/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, ValidateNested } from 'class-validator';

export class NotificationPreferenceDTO implements NotificationPreference {
  @IsEnum(NotificationType)
  public type!: NotificationType;

  @IsBoolean()
  public email!: boolean;
}

export class SaveNotificationPreferencesBodyDTO implements SaveNotificationPreferencesBody {
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => NotificationPreferenceDTO)
  public preferences!: NotificationPreferenceDTO[];
}
