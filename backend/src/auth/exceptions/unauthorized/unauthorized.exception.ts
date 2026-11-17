import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

export class UnauthorizedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.UNAUTHORIZED);
  }
}
