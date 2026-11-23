import type {
  CreateTransactionBody,
  ListTransactionsQuery,
  PaginatedResponse,
  ReviewBatchBody,
  ReviewBatchResponse,
  ReviewTransactionBody,
  Transaction,
  UpdateTransactionBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/** O que quem pede pode fazer com os comprovantes de uma transação. */
export interface AttachmentAccess {
  readonly canSee: boolean;
  readonly canWrite: boolean;
}

export abstract class ITransactionsService {
  /** 404 se a transação não é visível para quem pede. */
  public abstract getAttachmentAccess(
    id: Transaction['id'],
    context: RequestContext,
  ): Promise<AttachmentAccess>;

  /** Lista já com a privacidade da mesada aplicada (UC-16, UC-17). */
  public abstract list(
    query: ListTransactionsQuery,
    context: RequestContext,
  ): Promise<PaginatedResponse<Transaction>>;

  /** 404 se não existe, está arquivada ou não é visível para quem pede. */
  public abstract getVisible(id: Transaction['id'], context: RequestContext): Promise<Transaction>;

  public abstract create(
    body: CreateTransactionBody,
    context: RequestContext,
  ): Promise<Transaction>;

  public abstract update(
    id: Transaction['id'],
    body: UpdateTransactionBody,
    context: RequestContext,
  ): Promise<Transaction>;

  /** Revisão de uma importada (UC-23): conta, data e valor ficam os do banco. */
  public abstract review(
    id: Transaction['id'],
    body: ReviewTransactionBody,
    context: RequestContext,
  ): Promise<Transaction>;

  /** Revisão em lote: a mesma subcategoria em várias, ou só confirmar as sem itens. */
  public abstract reviewBatch(
    body: ReviewBatchBody,
    context: RequestContext,
  ): Promise<ReviewBatchResponse>;

  public abstract archive(
    id: Transaction['id'],
    updatedAt: Transaction['updatedAt'],
    context: RequestContext,
  ): Promise<void>;
}
