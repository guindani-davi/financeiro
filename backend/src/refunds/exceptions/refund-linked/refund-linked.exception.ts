import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** A alteração apagaria um item, uma parte ou um reembolso que tem vínculos ou baixas. */
export class RefundLinkedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.REFUND_LINKED);
  }
}
