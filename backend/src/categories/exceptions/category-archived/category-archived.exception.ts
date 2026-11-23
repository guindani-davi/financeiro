import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Subcategoria nova (ou reativada) numa categoria arquivada. */
export class CategoryArchivedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.CATEGORY_ARCHIVED);
  }
}
