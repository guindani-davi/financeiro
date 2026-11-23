import type { AttachmentRecord, NewAttachmentData } from '../mappers/attachment.mapper.js';

export abstract class IAttachmentsRepository {
  /** Anexos ativos da transação, do mais antigo ao mais novo. */
  public abstract listByTransaction(transactionId: string): Promise<AttachmentRecord[]>;

  /** Inclusive arquivado; `null` se não existe. */
  public abstract findById(id: string): Promise<AttachmentRecord | null>;

  public abstract create(data: NewAttachmentData, actorId: string): Promise<AttachmentRecord>;

  /** `false` = alguém alterou (ou já excluiu) desde `expectedUpdatedAt`. */
  public abstract archive(id: string, expectedUpdatedAt: string, actorId: string): Promise<boolean>;
}
