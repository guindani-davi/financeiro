import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmailProvider,
  type EnvironmentVariables,
} from '../common/config/environment-variables.js';
import { IEmailService } from './i.email.service.js';
import { LogEmailService } from './implementations/log.email.service.js';
import { ResendEmailService } from './implementations/resend.email.service.js';

@Global()
@Module({
  providers: [
    {
      provide: IEmailService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): IEmailService =>
        config.getOrThrow('EMAIL_PROVIDER', { infer: true }) === EmailProvider.RESEND
          ? new ResendEmailService(config)
          : new LogEmailService(),
    },
  ],
  exports: [IEmailService],
})
export class EmailModule {}
