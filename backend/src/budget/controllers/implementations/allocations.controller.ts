import type { AllocationCandidate, AllowanceAllocation } from '@financeiro/shared';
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
import { CreateAllowanceAllocationBodyDTO } from '../../dtos/budget.dtos.js';
import { IAllocationsService } from '../../services/i.allocations.service.js';
import { IAllocationsController } from '../i.allocations.controller.js';

/** Destinar a sobra da mesada a uma reserva (UC-37). */
@Controller('allowances/allocations')
export class AllocationsController extends IAllocationsController {
  private readonly allocationsService: IAllocationsService;

  public constructor(allocationsService: IAllocationsService) {
    super();
    this.allocationsService = allocationsService;
  }

  /** Aportes que podem receber a destinação. */
  @Get('candidates')
  public candidates(): Promise<AllocationCandidate[]> {
    return this.allocationsService.candidates();
  }

  @Post()
  public create(
    @Body() body: CreateAllowanceAllocationBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<AllowanceAllocation> {
    return this.allocationsService.create(body, context);
  }

  /** Desfazer: o valor volta ao acumulado. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<void> {
    return this.allocationsService.archive(id, context);
  }
}
