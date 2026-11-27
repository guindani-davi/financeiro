import { Module } from '@nestjs/common';
import { PeopleController } from './controllers/implementations/people.controller.js';
import { IPeopleRepository } from './repositories/i.people.repository.js';
import { PeopleRepository } from './repositories/implementations/people.repository.js';
import { IPeopleService } from './services/i.people.service.js';
import { PeopleService } from './services/implementations/people.service.js';

@Module({
  controllers: [PeopleController],
  providers: [
    { provide: IPeopleRepository, useClass: PeopleRepository },
    { provide: IPeopleService, useClass: PeopleService },
  ],
  exports: [IPeopleService],
})
export class PeopleModule {}
