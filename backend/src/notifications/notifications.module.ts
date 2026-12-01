import { Module } from '@nestjs/common';
import { CardsModule } from '../cards/cards.module.js';
import { InvestmentsModule } from '../investments/investments.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsController } from './controllers/implementations/notifications.controller.js';
import { INotificationsRepository } from './repositories/i.notifications.repository.js';
import { NotificationsRepository } from './repositories/implementations/notifications.repository.js';
import { INotificationsService } from './services/i.notifications.service.js';
import { NotificationsService } from './services/implementations/notifications.service.js';

@Module({
  imports: [UsersModule, CardsModule, InvestmentsModule],
  controllers: [NotificationsController],
  providers: [
    { provide: INotificationsRepository, useClass: NotificationsRepository },
    { provide: INotificationsService, useClass: NotificationsService },
  ],
  exports: [INotificationsService],
})
export class NotificationsModule {}
