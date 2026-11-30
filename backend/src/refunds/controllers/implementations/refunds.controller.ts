import type { OpenShare, RefundDetail, RefundPurchaseItem } from '@financeiro/shared';
import {
  Body,
  Controller,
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
import { OpenSharesQueryDTO, SaveRefundLinksBodyDTO } from '../../dtos/refund.dtos.js';
import { IRefundsService } from '../../services/i.refunds.service.js';
import { IRefundsController } from '../i.refunds.controller.js';

@Controller('refunds')
export class RefundsController extends IRefundsController {
  private readonly refundsService: IRefundsService;

  public constructor(refundsService: IRefundsService) {
    super();
    this.refundsService = refundsService;
  }

  @Get('open-shares')
  public openShares(@Query() query: OpenSharesQueryDTO): Promise<OpenShare[]> {
    return this.refundsService.openShares(query.personId);
  }

  @Get(':id')
  public get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<RefundDetail> {
    return this.refundsService.get(id, context);
  }

  @Get(':id/purchase-items')
  public purchaseItems(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<RefundPurchaseItem[]> {
    return this.refundsService.purchaseItems(id, context);
  }

  @Put(':id/links')
  public saveLinks(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveRefundLinksBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<RefundDetail> {
    return this.refundsService.saveLinks(id, body, context);
  }
}
