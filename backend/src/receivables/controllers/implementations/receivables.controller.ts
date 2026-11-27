import type {
  ApplyCreditResponse,
  PersonReceivableDetail,
  ReceivablesSummary,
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
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { CreateWriteOffBodyDTO, UndoWriteOffQueryDTO } from '../../dtos/receivable.dtos.js';
import { IReceivablesService } from '../../services/i.receivables.service.js';
import { IReceivablesController } from '../i.receivables.controller.js';

@Controller('receivables')
export class ReceivablesController extends IReceivablesController {
  private readonly receivablesService: IReceivablesService;

  public constructor(receivablesService: IReceivablesService) {
    super();
    this.receivablesService = receivablesService;
  }

  @Get()
  public summary(): Promise<ReceivablesSummary> {
    return this.receivablesService.summary();
  }

  @Post('write-offs')
  public createWriteOff(
    @Body() body: CreateWriteOffBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<PersonReceivableDetail> {
    return this.receivablesService.createWriteOff(body, context);
  }

  /** Desfazer a baixa = arquivar. */
  @Delete('write-offs/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public undoWriteOff(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: UndoWriteOffQueryDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.receivablesService.undoWriteOff(id, query.updatedAt, context);
  }

  @Get(':personId')
  public detail(
    @Param('personId', ParseUUIDPipe) personId: string,
  ): Promise<PersonReceivableDetail> {
    return this.receivablesService.detail(personId);
  }

  @Post(':personId/apply-credit')
  public async applyCredit(
    @Param('personId', ParseUUIDPipe) personId: string,
    @CurrentUser() context: RequestContext,
  ): Promise<ApplyCreditResponse> {
    return { appliedCents: await this.receivablesService.applyCredit(personId, context) };
  }
}
