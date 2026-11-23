import type { Attachment, AttachmentDownload } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** Arquivo recebido no upload (do multer, em memória). */
export interface UploadedFile {
  readonly buffer: Buffer;
  readonly size: number;
  readonly originalname: string;
}

/** Comprovantes das transações (UC-15). */
export abstract class IAttachmentsService {
  /** Vazio quando quem pede não pode ver os comprovantes (transação com mesada do outro). */
  public abstract list(transactionId: string, context: RequestContext): Promise<Attachment[]>;

  public abstract upload(
    transactionId: string,
    file: UploadedFile | undefined,
    context: RequestContext,
  ): Promise<Attachment>;

  /** URL assinada de 5 minutos. 404 para quem não pode ver o comprovante. */
  public abstract getDownload(id: string, context: RequestContext): Promise<AttachmentDownload>;

  /** Excluir = arquivar; o arquivo fica no bucket (histórico). */
  public abstract archive(id: string, updatedAt: string, context: RequestContext): Promise<void>;
}
