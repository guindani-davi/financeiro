import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AccountsModule } from './accounts/accounts.module.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BudgetModule } from './budget/budget.module.js';
import { CardsModule } from './cards/cards.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { CommitmentsModule } from './commitments/commitments.module.js';
import { ClockModule } from './clock/clock.module.js';
import { validateEnvironment } from './common/config/environment-variables.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { LoggingInterceptor } from './common/interceptors/logging/logging.interceptor.js';
import { ResponseInterceptor } from './common/interceptors/response/response.interceptor.js';
import { createValidationPipe } from './common/pipes/validation.pipe.factory.js';
import { CryptoModule } from './crypto/crypto.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EmailModule } from './email/email.module.js';
import { FinancingModule } from './financing/financing.module.js';
import { HealthModule } from './health/health.module.js';
import { HistoryModule } from './history/history.module.js';
import { IdsModule } from './ids/ids.module.js';
import { InstitutionsModule } from './institutions/institutions.module.js';
import { InvestmentsModule } from './investments/investments.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PeopleModule } from './people/people.module.js';
import { ReceivablesModule } from './receivables/receivables.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { ReservesModule } from './reserves/reserves.module.js';
import { RefundsModule } from './refunds/refunds.module.js';
import { StorageModule } from './storage/storage.module.js';
import { TransactionsModule } from './transactions/transactions.module.js';
import { TransfersModule } from './transfers/transfers.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnvironment,
      // Em produção, nada vem do backend/.env: uma variável esquecida derruba a API (ou o
      // script user:create) em vez de cair, sem aviso, no valor local (ex.: o pepper local).
      ignoreEnvFile: process.env['NODE_ENV'] === 'production',
    }),
    ClockModule,
    IdsModule,
    DatabaseModule,
    CryptoModule,
    EmailModule,
    StorageModule,
    HealthModule,
    UsersModule,
    AuthModule,
    InstitutionsModule,
    AccountsModule,
    CategoriesModule,
    TransactionsModule,
    TransfersModule,
    InvestmentsModule,
    ReservesModule,
    FinancingModule,
    ReportsModule,
    HistoryModule,
    AttachmentsModule,
    DashboardModule,
    CardsModule,
    CommitmentsModule,
    BudgetModule,
    NotificationsModule,
    PeopleModule,
    RefundsModule,
    ReceivablesModule,
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
