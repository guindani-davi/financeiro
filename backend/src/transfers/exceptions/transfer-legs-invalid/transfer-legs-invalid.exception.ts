import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** As pontas violaram a regra do banco (TRANSFER_LEGS_INVALID). */
export class TransferLegsInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.TRANSFER_LEGS_INVALID);
  }
}
