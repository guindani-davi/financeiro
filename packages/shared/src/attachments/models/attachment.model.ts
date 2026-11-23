/** Tamanho máximo de um comprovante: o corpo de uma função da Vercel tem limite de 4,5 MB. */
export const ATTACHMENT_MAX_BYTES = 4 * 1024 * 1024;

export const ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/heic',
] as const;

export type AttachmentMimeType = (typeof ATTACHMENT_MIME_TYPES)[number];

/** Comprovante de uma transação (o arquivo fica no bucket privado; baixa-se por URL assinada). */
export class Attachment {
  public constructor(
    public readonly id: string,
    public readonly transactionId: string,
    /** Nome original do arquivo, só para exibir e baixar. */
    public readonly fileName: string,
    public readonly mimeType: AttachmentMimeType,
    public readonly sizeBytes: number,
    /** ISO 8601. */
    public readonly createdAt: string,
    /** ISO 8601. Enviado de volta ao excluir (optimistic locking). */
    public readonly updatedAt: string,
  ) {}
}

/** Link temporário para baixar um comprovante. */
export interface AttachmentDownload {
  url: string;
  /** ISO 8601. */
  expiresAt: string;
}
