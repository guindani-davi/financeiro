import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

export class TooManyLoginAttemptsException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.TOO_MANY_LOGIN_ATTEMPTS);
  }
}
