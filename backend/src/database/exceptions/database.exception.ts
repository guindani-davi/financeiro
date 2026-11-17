import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../common/exceptions/domain/domain.exception.js';

/** Erro inesperado do banco. A causa é logada, mas nunca enviada ao cliente. */
export class DatabaseException extends DomainException {
  public constructor(public override readonly cause?: unknown) {
    super(DomainExceptionCode.DATABASE_ERROR);
  }
}
