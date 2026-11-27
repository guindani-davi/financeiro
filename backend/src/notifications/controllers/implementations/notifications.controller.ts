import type { NotificationList, NotificationPreference } from '@financeiro/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { SaveNotificationPreferencesBodyDTO } from '../../dtos/notification.dtos.js';
import { INotificationsService } from '../../services/i.notifications.service.js';
import { INotificationsController } from '../i.notifications.controller.js';

/** Central de avisos de quem pede (UC-38). */
@Controller('notifications')
export class NotificationsController extends INotificationsController {
  private readonly notificationsService: INotificationsService;

  public constructor(notificationsService: INotificationsService) {
    super();
    this.notificationsService = notificationsService;
  }

  @Get()
  public list(@CurrentUser() context: RequestContext): Promise<NotificationList> {
    return this.notificationsService.list(context);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  public markAllRead(@CurrentUser() context: RequestContext): Promise<void> {
    return this.notificationsService.markRead(null, context);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  public markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.notificationsService.markRead(id, context);
  }

  @Get('preferences')
  public preferences(@CurrentUser() context: RequestContext): Promise<NotificationPreference[]> {
    return this.notificationsService.preferences(context);
  }

  @Put('preferences')
  public savePreferences(
    @Body() body: SaveNotificationPreferencesBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<NotificationPreference[]> {
    return this.notificationsService.savePreferences(body, context);
  }
}
