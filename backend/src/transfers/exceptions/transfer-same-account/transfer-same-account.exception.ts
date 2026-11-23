import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Origem e destino iguais. */
export class TransferSameAccountException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.TRANSFER_SAME_ACCOUNT);
  }
}
