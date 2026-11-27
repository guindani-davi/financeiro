import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Rateio inválido (UC-41): fora de despesa, em mesada, pessoa inválida ou partes passando do item. */
export class SplitSharesInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.SPLIT_SHARES_INVALID);
  }
}
