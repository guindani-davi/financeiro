import { Attachment, type AttachmentMimeType } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../common/models/audit-stamp.js';
import type { Tables, TablesInsert } from '../../database/types.js';

export interface NewAttachmentData {
  readonly id: string;
  readonly transactionId: string;
  readonly storagePath: string;
  readonly fileName: string;
  readonly mimeType: AttachmentMimeType;
  readonly sizeBytes: number;
}

/** Anexo com o caminho no bucket, que nunca sai da API. */
export interface AttachmentRecord {
  readonly attachment: Attachment;
  readonly storagePath: string;
  readonly archivedAt: string | null;
}

@Injectable()
export class AttachmentMapper {
  public toRecord(row: Tables<'attachments'>): AttachmentRecord {
    return {
      attachment: new Attachment(
        row.id,
        row.transaction_id,
        row.file_name,
        row.mime_type as AttachmentMimeType,
        row.size_bytes,
        row.created_at,
        row.updated_at,
      ),
      storagePath: row.storage_path,
      archivedAt: row.archived_at,
    };
  }

  public toInsert(data: NewAttachmentData, audit: AuditStamp): TablesInsert<'attachments'> {
    return {
      id: data.id,
      transaction_id: data.transactionId,
      storage_path: data.storagePath,
      file_name: data.fileName,
      mime_type: data.mimeType,
      size_bytes: data.sizeBytes,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }
}
