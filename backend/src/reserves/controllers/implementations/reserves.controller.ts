import type { ReserveSummary } from '@financeiro/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  AddReserveLinkBodyDTO,
  CreateReserveBodyDTO,
  EndReserveLinkBodyDTO,
  UpdateReserveBodyDTO,
} from '../../dtos/reserve.dtos.js';
import { IReservesService } from '../../services/i.reserves.service.js';
import { IReservesController } from '../i.reserves.controller.js';

@Controller('reserves')
export class ReservesController extends IReservesController {
  private readonly reservesService: IReservesService;

  public constructor(reservesService: IReservesService) {
    super();
    this.reservesService = reservesService;
  }

  /** Tela Reservas (UC-53). */
  @Get()
  public list(): Promise<ReserveSummary[]> {
    return this.reservesService.list();
  }

  @Post()
  public create(
    @Body() body: CreateReserveBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<ReserveSummary> {
    return this.reservesService.create(body, context);
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateReserveBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<ReserveSummary> {
    return this.reservesService.update(id, body, context);
  }

  /** Vincular uma conta de investimento a partir de uma data (UC-54). */
  @Post(':id/links')
  public addLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AddReserveLinkBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<ReserveSummary> {
    return this.reservesService.addLink(id, body, context);
  }

  /** Encerrar um vínculo numa data (UC-54). */
  @Patch(':id/links/:linkId')
  public endLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('linkId', ParseUUIDPipe) linkId: string,
    @Body() body: EndReserveLinkBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<ReserveSummary> {
    return this.reservesService.endLink(id, linkId, body, context);
  }
}
