import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Vínculo de conta inválido (UC-54): sobreposição ou conta acima de 100%. */
export class ReserveAccountInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.RESERVE_ACCOUNT_INVALID);
  }
}
