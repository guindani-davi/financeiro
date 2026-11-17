import type { PostgrestError } from '@supabase/supabase-js';
import type { DomainException } from '../../common/exceptions/domain/domain.exception.js';
import { EntityAlreadyExistsException } from '../../common/exceptions/domain/implementations/entity-already-exists/entity-already-exists.exception.js';
import { EntityNotFoundException } from '../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { PostgresErrorCode } from '../enums/postgres-error-code.enum.js';
import { DatabaseException } from '../exceptions/database.exception.js';

export interface EntityLabels {
  /** Com artigo definido: "a conta". Usado em "Não encontramos a conta." */
  readonly definite: string;
  /** Com artigo indefinido: "uma conta". Usado em "Já existe uma conta com esses dados." */
  readonly indefinite: string;
}

/**
 * Converte um erro do PostgREST/Postgres em exceção de domínio
 * (docs/arquitetura/04-banco-de-dados.md, 8.1).
 * Chaves `P0001` das funções SQL são resolvidas por `functionErrors`.
 */
export function toDomainException(
  error: PostgrestError,
  labels: EntityLabels,
  functionErrors: Readonly<Record<string, () => DomainException>> = {},
): DomainException {
  switch (error.code) {
    case PostgresErrorCode.UNIQUE_VIOLATION:
      return new EntityAlreadyExistsException(labels.indefinite);
    case PostgresErrorCode.FOREIGN_KEY_VIOLATION:
      return new EntityNotFoundException('o registro relacionado');
    case PostgresErrorCode.RAISE_EXCEPTION: {
      const factory = functionErrors[error.message];
      return factory ? factory() : new DatabaseException(error);
    }
    default:
      return new DatabaseException(error);
  }
}
