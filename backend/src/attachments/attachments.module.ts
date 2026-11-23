import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module.js';
import {
  AttachmentsController,
  TransactionAttachmentsController,
} from './controllers/implementations/attachments.controller.js';
import { AttachmentMapper } from './mappers/attachment.mapper.js';
import { IAttachmentsRepository } from './repositories/i.attachments.repository.js';
import { AttachmentsRepository } from './repositories/implementations/attachments.repository.js';
import { IAttachmentsService } from './services/i.attachments.service.js';
import { AttachmentsService } from './services/implementations/attachments.service.js';

@Module({
  imports: [TransactionsModule],
  controllers: [TransactionAttachmentsController, AttachmentsController],
  providers: [
    AttachmentMapper,
    { provide: IAttachmentsRepository, useClass: AttachmentsRepository },
    { provide: IAttachmentsService, useClass: AttachmentsService },
  ],
})
export class AttachmentsModule {}
