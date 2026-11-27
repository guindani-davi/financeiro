import type { Commitment } from '@financeiro/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { CreateCommitmentBodyDTO, UpdateCommitmentBodyDTO } from '../../dtos/commitment.dtos.js';
import { ICommitmentsService } from '../../services/i.commitments.service.js';
import { ICommitmentsController } from '../i.commitments.controller.js';

@Controller('commitments')
export class CommitmentsController extends ICommitmentsController {
  private readonly commitmentsService: ICommitmentsService;

  public constructor(commitmentsService: ICommitmentsService) {
    super();
    this.commitmentsService = commitmentsService;
  }

  @Get()
  public list(@CurrentUser() context: RequestContext): Promise<Commitment[]> {
    return this.commitmentsService.list(context);
  }

  @Post()
  public create(
    @Body() body: CreateCommitmentBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Commitment> {
    return this.commitmentsService.create(body, context);
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateCommitmentBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Commitment> {
    return this.commitmentsService.update(id, body, context);
  }
}
