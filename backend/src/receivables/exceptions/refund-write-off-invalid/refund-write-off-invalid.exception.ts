import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Baixa inválida (UC-43): passa do que falta da parte ou vai para subcategoria que não serve. */
export class RefundWriteOffInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.REFUND_WRITE_OFF_INVALID);
  }
}
