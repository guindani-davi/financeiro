import type { Institution } from '@financeiro/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { CreateInstitutionBodyDTO, UpdateInstitutionBodyDTO } from '../../dtos/institution.dtos.js';
import { IInstitutionsService } from '../../services/i.institutions.service.js';
import { IInstitutionsController } from '../i.institutions.controller.js';

@Controller('institutions')
export class InstitutionsController extends IInstitutionsController {
  private readonly institutionsService: IInstitutionsService;

  public constructor(institutionsService: IInstitutionsService) {
    super();
    this.institutionsService = institutionsService;
  }

  @Get()
  public list(): Promise<Institution[]> {
    return this.institutionsService.list();
  }

  @Post()
  public create(
    @Body() body: CreateInstitutionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Institution> {
    return this.institutionsService.create(body, context);
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateInstitutionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Institution> {
    return this.institutionsService.update(id, body, context);
  }
}
