import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** O Pluggy recusou o Client ID ou o Client Secret. */
export class PluggyCredentialsInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.PLUGGY_CREDENTIALS_INVALID);
  }
}
