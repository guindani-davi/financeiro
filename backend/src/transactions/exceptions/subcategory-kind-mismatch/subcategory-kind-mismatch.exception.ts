import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Subcategoria de receita numa despesa, ou o contrário. */
export class SubcategoryKindMismatchException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.SUBCATEGORY_KIND_MISMATCH);
  }
}
