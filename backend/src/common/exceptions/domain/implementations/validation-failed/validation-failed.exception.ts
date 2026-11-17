import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../domain.exception.js';

export class ValidationFailedException extends DomainException {
  public constructor(details: readonly string[]) {
    super(DomainExceptionCode.VALIDATION_FAILED, {}, details);
  }
}
