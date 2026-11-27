import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** A alteração apagaria um item ou um reembolso que tem vínculos: desvincule antes. */
export class RefundLinkedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.REFUND_LINKED);
  }
}
