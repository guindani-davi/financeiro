import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../domain.exception.js';

/** O registro mudou desde a leitura (optimistic locking por `updated_at`). */
export class ConcurrentModificationException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.CONCURRENT_MODIFICATION);
  }
}
