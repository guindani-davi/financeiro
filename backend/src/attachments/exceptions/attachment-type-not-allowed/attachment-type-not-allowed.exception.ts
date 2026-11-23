import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** O conteúdo do arquivo não é PDF, JPEG, PNG nem HEIC. */
export class AttachmentTypeNotAllowedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ATTACHMENT_TYPE_NOT_ALLOWED);
  }
}
