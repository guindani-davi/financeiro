import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

export class InvalidRefreshTokenException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.INVALID_REFRESH_TOKEN);
  }
}
