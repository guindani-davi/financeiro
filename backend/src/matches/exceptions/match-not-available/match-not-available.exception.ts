import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** A sugestão não existe mais para quem pede (alguma ponta mudou, foi aceita ou ignorada). */
export class MatchNotAvailableException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.MATCH_NOT_AVAILABLE);
  }
}
