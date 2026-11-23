import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Subcategoria arquivada (ou de categoria arquivada) num item novo. */
export class SubcategoryArchivedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.SUBCATEGORY_ARCHIVED);
  }
}
