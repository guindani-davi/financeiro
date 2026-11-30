import type { Response } from 'express';
import type { PaginatedResponse, Transaction } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  ArchiveTransactionQueryDTO,
  CreateTransactionBodyDTO,
  ListTransactionsQueryDTO,
  UpdateTransactionBodyDTO,
} from '../dtos/transaction.dtos.js';

export abstract class ITransactionsController {
  public abstract list(
    query: ListTransactionsQueryDTO,
    context: RequestContext,
  ): Promise<PaginatedResponse<Transaction>>;

  /** Responde o CSV direto (sem o envelope `{ data }`). */
  public abstract exportCsv(
    query: ListTransactionsQueryDTO,
    context: RequestContext,
    response: Response,
  ): Promise<void>;

  public abstract getById(id: string, context: RequestContext): Promise<Transaction>;

  public abstract create(
    body: CreateTransactionBodyDTO,
    context: RequestContext,
  ): Promise<Transaction>;

  public abstract update(
    id: string,
    body: UpdateTransactionBodyDTO,
    context: RequestContext,
  ): Promise<Transaction>;

  public abstract archive(
    id: string,
    query: ArchiveTransactionQueryDTO,
    context: RequestContext,
  ): Promise<void>;
}
