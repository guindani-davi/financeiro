import type {
  InvestmentAccountDetail,
  InvestmentMovement,
  InvestmentSnapshot,
  InvestmentsOverview,
} from '@financeiro/shared';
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
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  CreateInvestmentMovementBodyDTO,
  SaveInvestmentSnapshotBodyDTO,
} from '../../dtos/investment.dtos.js';
import { IInvestmentsService } from '../../services/i.investments.service.js';
import { IInvestmentsController } from '../i.investments.controller.js';

@Controller('investments')
export class InvestmentsController extends IInvestmentsController {
  private readonly investmentsService: IInvestmentsService;

  public constructor(investmentsService: IInvestmentsService) {
    super();
    this.investmentsService = investmentsService;
  }

  /** Tela Investimentos (UC-52). */
  @Get()
  public overview(): Promise<InvestmentsOverview> {
    return this.investmentsService.overview();
  }

  @Get(':accountId')
  public detail(
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<InvestmentAccountDetail> {
    return this.investmentsService.detail(accountId);
  }

  /** Retrato do dia (UC-51); de novo no mesmo dia substitui. */
  @Post(':accountId/snapshots')
  public saveSnapshot(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: SaveInvestmentSnapshotBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<InvestmentSnapshot> {
    return this.investmentsService.saveSnapshot(accountId, body, context);
  }

  @Delete(':accountId/snapshots/:snapshotId')
  @HttpCode(HttpStatus.NO_CONTENT)
  public deleteSnapshot(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('snapshotId', ParseUUIDPipe) snapshotId: string,
  ): Promise<void> {
    return this.investmentsService.deleteSnapshot(accountId, snapshotId);
  }

  /** Aporte, resgate ou ajuste (UC-50). */
  @Post(':accountId/movements')
  public createMovement(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: CreateInvestmentMovementBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<InvestmentMovement> {
    return this.investmentsService.createMovement(accountId, body, context);
  }

  /** Excluir = arquivar o movimento e as pontas. */
  @Delete(':accountId/movements/:movementId')
  @HttpCode(HttpStatus.NO_CONTENT)
  public archiveMovement(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('movementId', ParseUUIDPipe) movementId: string,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.investmentsService.archiveMovement(accountId, movementId, context);
  }
}
