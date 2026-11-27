import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Orçamento só em categoria de despesa, e não na da mesada (UC-33). */
export class BudgetCategoryInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.BUDGET_CATEGORY_INVALID);
  }
}
