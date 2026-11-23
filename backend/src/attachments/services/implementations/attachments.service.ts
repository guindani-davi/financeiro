import { ATTACHMENT_MAX_BYTES, type Attachment, type AttachmentDownload } from '@financeiro/shared';
import { Injectable, Logger } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IStorageService } from '../../../storage/i.storage.service.js';
import { TransactionWriteForbiddenException } from '../../../transactions/exceptions/transaction-write-forbidden/transaction-write-forbidden.exception.js';
import { ITransactionsService } from '../../../transactions/services/i.transactions.service.js';
import { AttachmentTooLargeException } from '../../exceptions/attachment-too-large/attachment-too-large.exception.js';
import { AttachmentTypeNotAllowedException } from '../../exceptions/attachment-type-not-allowed/attachment-type-not-allowed.exception.js';
import type { AttachmentRecord } from '../../mappers/attachment.mapper.js';
import { detectFileType, extensionOf } from '../../policies/file-signature.js';
import { IAttachmentsRepository } from '../../repositories/i.attachments.repository.js';
import { IAttachmentsService, type UploadedFile } from '../i.attachments.service.js';

const DOWNLOAD_URL_SECONDS = 5 * 60;
const FILE_NAME_MAX_LENGTH = 200;

/** Nome original só para exibir: sem caminhos e sem caracteres de controle. */
function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (cleaned || 'comprovante').slice(0, FILE_NAME_MAX_LENGTH);
}

@Injectable()
export class AttachmentsService extends IAttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);
  private readonly repository: IAttachmentsRepository;
  private readonly transactionsService: ITransactionsService;
  private readonly storage: IStorageService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IAttachmentsRepository,
    transactionsService: ITransactionsService,
    storage: IStorageService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.transactionsService = transactionsService;
    this.storage = storage;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async list(transactionId: string, context: RequestContext): Promise<Attachment[]> {
    const access = await this.transactionsService.getAttachmentAccess(transactionId, context);
    if (!access.canSee) {
      return [];
    }
    const records = await this.repository.listByTransaction(transactionId);
    return records.map((record) => record.attachment);
  }

  public async upload(
    transactionId: string,
    file: UploadedFile | undefined,
    context: RequestContext,
  ): Promise<Attachment> {
    const access = await this.transactionsService.getAttachmentAccess(transactionId, context);
    if (!access.canWrite) {
      throw new TransactionWriteForbiddenException();
    }
    if (!file) {
      throw new ValidationFailedException(['file: envie o arquivo no campo "file"']);
    }
    if (file.size === 0 || file.size > ATTACHMENT_MAX_BYTES) {
      throw new AttachmentTooLargeException();
    }
    const mimeType = detectFileType(file.buffer);
    if (!mimeType) {
      throw new AttachmentTypeNotAllowedException();
    }

    const id = this.idGenerator.generate();
    const now = this.clock.now();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const storagePath = `transactions/${year}/${month}/${id}.${extensionOf(mimeType)}`;

    await this.storage.upload(storagePath, file.buffer, mimeType);
    try {
      const record = await this.repository.create(
        {
          id,
          transactionId,
          storagePath,
          fileName: cleanFileName(file.originalname),
          mimeType,
          sizeBytes: file.size,
        },
        context.userId,
      );
      return record.attachment;
    } catch (error) {
      // Compensação: sem o registro, o arquivo ficaria órfão no bucket.
      await this.storage.remove(storagePath).catch((removeError: unknown) => {
        this.logger.error(`Arquivo órfão no Storage: ${storagePath}`, String(removeError));
      });
      throw error;
    }
  }

  public async getDownload(id: string, context: RequestContext): Promise<AttachmentDownload> {
    const record = await this.findVisible(id, context);
    const expiresAt = new Date(this.clock.now().getTime() + DOWNLOAD_URL_SECONDS * 1000);
    const url = await this.storage.createSignedUrl(
      record.storagePath,
      DOWNLOAD_URL_SECONDS,
      record.attachment.fileName,
    );
    return { url, expiresAt: expiresAt.toISOString() };
  }

  public async archive(id: string, updatedAt: string, context: RequestContext): Promise<void> {
    const record = await this.findVisible(id, context);
    const access = await this.transactionsService.getAttachmentAccess(
      record.attachment.transactionId,
      context,
    );
    if (!access.canWrite) {
      throw new TransactionWriteForbiddenException();
    }
    if (!(await this.repository.archive(id, updatedAt, context.userId))) {
      throw new ConcurrentModificationException();
    }
  }

  /** O comprovante "não existe" para quem não pode vê-lo (UC-15). */
  private async findVisible(id: string, context: RequestContext): Promise<AttachmentRecord> {
    const record = await this.repository.findById(id);
    if (!record || record.archivedAt !== null) {
      throw new EntityNotFoundException('o comprovante');
    }
    const access = await this.transactionsService.getAttachmentAccess(
      record.attachment.transactionId,
      context,
    );
    if (!access.canSee) {
      throw new EntityNotFoundException('o comprovante');
    }
    return record;
  }
}
