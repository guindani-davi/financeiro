import type { Transfer } from '@financeiro/shared';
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
  ArchiveTransferQueryDTO,
  CreateTransferBodyDTO,
  UpdateTransferBodyDTO,
} from '../../dtos/transfer.dtos.js';
import { ITransfersService } from '../../services/i.transfers.service.js';
import { ITransfersController } from '../i.transfers.controller.js';

@Controller('transfers')
export class TransfersController extends ITransfersController {
  private readonly transfersService: ITransfersService;

  public constructor(transfersService: ITransfersService) {
    super();
    this.transfersService = transfersService;
  }

  @Get(':id')
  public getById(@Param('id', ParseUUIDPipe) id: string): Promise<Transfer> {
    return this.transfersService.getById(id);
  }

  @Post()
  public create(
    @Body() body: CreateTransferBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Transfer> {
    return this.transfersService.create(body, context);
  }

  @Put(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransferBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Transfer> {
    return this.transfersService.update(id, body, context);
  }

  /** Excluir = arquivar as duas pontas (G4). */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ArchiveTransferQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.transfersService.archive(id, query.updatedAt, context);
  }
}
