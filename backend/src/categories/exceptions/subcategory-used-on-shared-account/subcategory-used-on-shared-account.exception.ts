import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Tornar privada uma subcategoria usada em conta do casal. */
export class SubcategoryUsedOnSharedAccountException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.SUBCATEGORY_USED_ON_SHARED_ACCOUNT);
  }
}
