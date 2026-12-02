import type { FinancingPaymentCandidate, FinancingSummary } from '@financeiro/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  CreateFinancingPrepaymentBodyDTO,
  PaymentCandidatesQueryDTO,
  SaveFinancingContractBodyDTO,
  SaveFinancingInstallmentBodyDTO,
} from '../../dtos/financing.dtos.js';
import { IFinancingService } from '../../services/i.financing.service.js';
import { IFinancingController } from '../i.financing.controller.js';

/** Financiamento de uma conta `financing` (UC-55, UC-56). As escritas devolvem a tela atualizada. */
@Controller('financing')
export class FinancingController extends IFinancingController {
  private readonly financingService: IFinancingService;

  public constructor(financingService: IFinancingService) {
    super();
    this.financingService = financingService;
  }

  @Get(':accountId')
  public summary(@Param('accountId', ParseUUIDPipe) accountId: string): Promise<FinancingSummary> {
    return this.financingService.summary(accountId);
  }

  @Put(':accountId/contract')
  public saveContract(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: SaveFinancingContractBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<FinancingSummary> {
    return this.financingService.saveContract(accountId, body, context);
  }

  @Post(':accountId/installments')
  public createInstallment(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: SaveFinancingInstallmentBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<FinancingSummary> {
    return this.financingService.createInstallment(accountId, body, context);
  }

  @Put(':accountId/installments/:installmentId')
  public updateInstallment(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Body() body: SaveFinancingInstallmentBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<FinancingSummary> {
    return this.financingService.updateInstallment(accountId, installmentId, body, context);
  }

  @Delete(':accountId/installments/:installmentId')
  public deleteInstallment(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
  ): Promise<FinancingSummary> {
    return this.financingService.deleteInstallment(accountId, installmentId);
  }

  @Post(':accountId/prepayments')
  public createPrepayment(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: CreateFinancingPrepaymentBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<FinancingSummary> {
    return this.financingService.createPrepayment(accountId, body, context);
  }

  @Delete(':accountId/prepayments/:prepaymentId')
  public archivePrepayment(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('prepaymentId', ParseUUIDPipe) prepaymentId: string,
    @CurrentUser() context: RequestContext,
  ): Promise<FinancingSummary> {
    return this.financingService.archivePrepayment(accountId, prepaymentId, context);
  }

  /** Despesas que podem ser o pagamento de uma parcela (mesmo valor, até 15 dias). */
  @Get(':accountId/payment-candidates')
  public paymentCandidates(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Query() query: PaymentCandidatesQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<FinancingPaymentCandidate[]> {
    return this.financingService.paymentCandidates(
      accountId,
      query.dueDate,
      query.totalCents,
      context,
    );
  }
}
