import type { PaginatedResponse, ReviewBatchResponse, Transaction } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type {
  ArchiveTransactionQueryDTO,
  CreateTransactionBodyDTO,
  ListTransactionsQueryDTO,
  ReviewBatchBodyDTO,
  ReviewTransactionBodyDTO,
  UpdateTransactionBodyDTO,
} from '../dtos/transaction.dtos.js';

export abstract class ITransactionsController {
  public abstract list(
    query: ListTransactionsQueryDTO,
    context: RequestContext,
  ): Promise<PaginatedResponse<Transaction>>;

  public abstract getById(id: string, context: RequestContext): Promise<Transaction>;

  public abstract reviewBatch(
    body: ReviewBatchBodyDTO,
    context: RequestContext,
  ): Promise<ReviewBatchResponse>;

  public abstract review(
    id: string,
    body: ReviewTransactionBodyDTO,
    context: RequestContext,
  ): Promise<Transaction>;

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
