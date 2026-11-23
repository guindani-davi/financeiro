import type { PaginatedResponse, ReviewBatchResponse, Transaction } from '@financeiro/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  ArchiveTransactionQueryDTO,
  CreateTransactionBodyDTO,
  ListTransactionsQueryDTO,
  ReviewBatchBodyDTO,
  ReviewTransactionBodyDTO,
  UpdateTransactionBodyDTO,
} from '../../dtos/transaction.dtos.js';
import { ITransactionsService } from '../../services/i.transactions.service.js';
import { ITransactionsController } from '../i.transactions.controller.js';

@Controller('transactions')
export class TransactionsController extends ITransactionsController {
  private readonly transactionsService: ITransactionsService;

  public constructor(transactionsService: ITransactionsService) {
    super();
    this.transactionsService = transactionsService;
  }

  @Get()
  public list(
    @Query() query: ListTransactionsQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<PaginatedResponse<Transaction>> {
    return this.transactionsService.list(query, context);
  }

  @Get(':id')
  public getById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<Transaction> {
    return this.transactionsService.getVisible(id, context);
  }

  @Post()
  public create(
    @Body() body: CreateTransactionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Transaction> {
    return this.transactionsService.create(body, context);
  }

  /** Revisão em lote da caixa de entrada (UC-23). */
  @Post('review-batch')
  @HttpCode(HttpStatus.OK)
  public reviewBatch(
    @Body() body: ReviewBatchBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<ReviewBatchResponse> {
    return this.transactionsService.reviewBatch(body, context);
  }

  /** Revisão de uma importada (UC-23). */
  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  public review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewTransactionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Transaction> {
    return this.transactionsService.review(id, body, context);
  }

  @Put(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransactionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Transaction> {
    return this.transactionsService.update(id, body, context);
  }

  /** Excluir = arquivar (G4). */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ArchiveTransactionQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.transactionsService.archive(id, query.updatedAt, context);
  }
}
