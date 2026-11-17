import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmailProvider,
  type EnvironmentVariables,
} from '../common/config/environment-variables.js';
import { IEmailService } from './i.email.service.js';
import { DisabledEmailService } from './implementations/disabled.email.service.js';
import { LogEmailService } from './implementations/log.email.service.js';
import { MailgunEmailService } from './implementations/mailgun.email.service.js';
import { ResendEmailService } from './implementations/resend.email.service.js';

@Global()
@Module({
  providers: [
    {
      provide: IEmailService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): IEmailService => {
        switch (config.getOrThrow('EMAIL_PROVIDER', { infer: true })) {
          case EmailProvider.RESEND:
            return new ResendEmailService(config);
          case EmailProvider.MAILGUN:
            return new MailgunEmailService(config);
          case EmailProvider.DISABLED:
            return new DisabledEmailService();
          case EmailProvider.LOG:
            return new LogEmailService();
        }
      },
    },
  ],
  exports: [IEmailService],
})
export class EmailModule {}
