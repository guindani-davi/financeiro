import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** O Pluggy não respondeu ou respondeu um erro inesperado. */
export class PluggyUnavailableException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.PLUGGY_UNAVAILABLE);
  }
}
