import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** `ENCRYPTION_KEY` ausente: só as rotas do Open Finance precisam dela. */
export class EncryptionNotConfiguredException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ENCRYPTION_NOT_CONFIGURED);
  }
}
