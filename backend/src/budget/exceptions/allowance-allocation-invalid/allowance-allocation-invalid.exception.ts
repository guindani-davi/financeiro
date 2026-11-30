import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Destinação da sobra inválida (UC-37): aporte, vínculo ou valor. */
export class AllowanceAllocationInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ALLOWANCE_ALLOCATION_INVALID);
  }
}
