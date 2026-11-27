import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { CronSecretGuard } from '../common/guards/cron-secret.guard.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { UsersModule } from '../users/users.module.js';
import { CommitmentOccurrencesController } from './controllers/implementations/commitment-occurrences.controller.js';
import { CommitmentsController } from './controllers/implementations/commitments.controller.js';
import { PlanningJobsController } from './controllers/implementations/planning-jobs.controller.js';
import { ICommitmentsRepository } from './repositories/i.commitments.repository.js';
import { CommitmentsRepository } from './repositories/implementations/commitments.repository.js';
import { ICommitmentsService } from './services/i.commitments.service.js';
import { CommitmentsService } from './services/implementations/commitments.service.js';

@Module({
  imports: [AccountsModule, CategoriesModule, TransactionsModule, UsersModule, NotificationsModule],
  controllers: [CommitmentsController, CommitmentOccurrencesController, PlanningJobsController],
  providers: [
    CronSecretGuard,
    { provide: ICommitmentsRepository, useClass: CommitmentsRepository },
    { provide: ICommitmentsService, useClass: CommitmentsService },
  ],
})
export class CommitmentsModule {}
