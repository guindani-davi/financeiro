import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../domain.exception.js';

/** A sugestão não existe mais para quem pede (algum lançamento mudou, foi aceita ou ignorada). */
export class SuggestionNotAvailableException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.SUGGESTION_NOT_AVAILABLE);
  }
}
