import { DomainExceptionCode } from '@financeiro/shared';
import { type ArgumentsHost, HttpStatus, Logger, NotFoundException } from '@nestjs/common';
import { IClock } from '../../clock/i.clock.js';
import { DatabaseException } from '../../database/exceptions/database.exception.js';
import { ConcurrentModificationException } from '../exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

class FixedClock extends IClock {
  public now(): Date {
    return new Date('2026-11-16T12:00:00.000Z');
  }
}

function createHost() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter(new FixedClock());

  beforeAll(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('converte exceção de domínio em status e mensagem pt-BR', () => {
    const { host, status, json } = createHost();
    filter.catch(new EntityNotFoundException('a conta'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: DomainExceptionCode.ENTITY_NOT_FOUND,
        message: 'Não encontramos a conta.',
        timestamp: '2026-11-16T12:00:00.000Z',
      }),
    );
  });

  it('inclui os detalhes de validação', () => {
    const { host, json } = createHost();
    filter.catch(new ValidationFailedException(['nickname: should not be empty']), host);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ details: ['nickname: should not be empty'] }),
    );
  });

  it('responde 409 em modificação concorrente', () => {
    const { host, status } = createHost();
    filter.catch(new ConcurrentModificationException(), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
  });

  it('não expõe a causa de erros do banco', () => {
    const { host, status, json } = createHost();
    filter.catch(new DatabaseException(new Error('relation "secret" does not exist')), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('converte HttpException do Nest', () => {
    const { host, json } = createHost();
    filter.catch(new NotFoundException(), host);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ error: DomainExceptionCode.ROUTE_NOT_FOUND }),
    );
  });

  it('trata erros desconhecidos como 500 genérico', () => {
    const { host, status, json } = createHost();
    filter.catch(new TypeError('x is undefined'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: DomainExceptionCode.INTERNAL_ERROR,
        message: 'Ocorreu um erro inesperado. Tente de novo.',
      }),
    );
  });
});
