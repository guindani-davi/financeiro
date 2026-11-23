import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Arquivo vazio ou acima de 4 MB. */
export class AttachmentTooLargeException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ATTACHMENT_TOO_LARGE);
  }
}
