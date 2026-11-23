import { ATTACHMENT_MAX_BYTES, type Attachment, type AttachmentDownload } from '@financeiro/shared';
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile as UploadedFileParam,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { ArchiveTransactionQueryDTO } from '../../../transactions/dtos/transaction.dtos.js';
import { IAttachmentsService, type UploadedFile } from '../../services/i.attachments.service.js';
import {
  IAttachmentsController,
  ITransactionAttachmentsController,
} from '../i.attachments.controller.js';

@Controller('transactions/:transactionId/attachments')
export class TransactionAttachmentsController extends ITransactionAttachmentsController {
  private readonly attachmentsService: IAttachmentsService;

  public constructor(attachmentsService: IAttachmentsService) {
    super();
    this.attachmentsService = attachmentsService;
  }

  @Get()
  public list(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @CurrentUser() context: RequestContext,
  ): Promise<Attachment[]> {
    return this.attachmentsService.list(transactionId, context);
  }

  /** Multipart com o arquivo no campo `file`. O multer barra acima de 4 MB (413). */
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: ATTACHMENT_MAX_BYTES, files: 1 } }),
  )
  public upload(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @UploadedFileParam() file: UploadedFile | undefined,
    @CurrentUser() context: RequestContext,
  ): Promise<Attachment> {
    return this.attachmentsService.upload(transactionId, file, context);
  }
}

@Controller('attachments')
export class AttachmentsController extends IAttachmentsController {
  private readonly attachmentsService: IAttachmentsService;

  public constructor(attachmentsService: IAttachmentsService) {
    super();
    this.attachmentsService = attachmentsService;
  }

  @Get(':id/download-url')
  public getDownload(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<AttachmentDownload> {
    return this.attachmentsService.getDownload(id, context);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ArchiveTransactionQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.attachmentsService.archive(id, query.updatedAt, context);
  }
}
