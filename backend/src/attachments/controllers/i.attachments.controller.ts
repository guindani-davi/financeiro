import type { Attachment, AttachmentDownload } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { ArchiveTransactionQueryDTO } from '../../transactions/dtos/transaction.dtos.js';
import type { UploadedFile } from '../services/i.attachments.service.js';

export abstract class ITransactionAttachmentsController {
  public abstract list(transactionId: string, context: RequestContext): Promise<Attachment[]>;

  public abstract upload(
    transactionId: string,
    file: UploadedFile | undefined,
    context: RequestContext,
  ): Promise<Attachment>;
}

export abstract class IAttachmentsController {
  public abstract getDownload(id: string, context: RequestContext): Promise<AttachmentDownload>;

  public abstract archive(
    id: string,
    query: ArchiveTransactionQueryDTO,
    context: RequestContext,
  ): Promise<void>;
}
