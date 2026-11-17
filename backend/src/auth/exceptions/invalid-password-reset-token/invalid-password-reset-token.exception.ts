import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

export class InvalidPasswordResetTokenException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.INVALID_PASSWORD_RESET_TOKEN);
  }
}
