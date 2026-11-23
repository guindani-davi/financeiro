import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** O itemId não existe na aplicação Pluggy do usuário. */
export class PluggyItemNotFoundException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.PLUGGY_ITEM_NOT_FOUND);
  }
}
