import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Tornar privada uma subcategoria com itens rateados ou ligados a reembolso (G23). */
export class SubcategoryHasSharesException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.SUBCATEGORY_HAS_SHARES);
  }
}
