import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/**
 * Vínculos de reembolso que não fecham (UC-42): passam do reembolso, a parte recebe mais que o
 * esperado, o estorno passa da parte do casal do item ou o alvo não serve.
 */
export class RefundLinksInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.REFUND_LINKS_INVALID);
  }
}
