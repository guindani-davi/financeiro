import type { Person } from '@financeiro/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { CreatePersonBodyDTO, UpdatePersonBodyDTO } from '../../dtos/person.dtos.js';
import { IPeopleService } from '../../services/i.people.service.js';
import { IPeopleController } from '../i.people.controller.js';

@Controller('people')
export class PeopleController extends IPeopleController {
  private readonly peopleService: IPeopleService;

  public constructor(peopleService: IPeopleService) {
    super();
    this.peopleService = peopleService;
  }

  @Get()
  public list(): Promise<Person[]> {
    return this.peopleService.list();
  }

  @Post()
  public create(
    @Body() body: CreatePersonBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Person> {
    return this.peopleService.create(body, context);
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePersonBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Person> {
    return this.peopleService.update(id, body, context);
  }
}
