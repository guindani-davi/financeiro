import { Module } from '@nestjs/common';
import { InstitutionsController } from './controllers/implementations/institutions.controller.js';
import { InstitutionMapper } from './mappers/institution.mapper.js';
import { IInstitutionsRepository } from './repositories/i.institutions.repository.js';
import { InstitutionsRepository } from './repositories/implementations/institutions.repository.js';
import { IInstitutionsService } from './services/i.institutions.service.js';
import { InstitutionsService } from './services/implementations/institutions.service.js';

@Module({
  controllers: [InstitutionsController],
  providers: [
    InstitutionMapper,
    { provide: IInstitutionsRepository, useClass: InstitutionsRepository },
    { provide: IInstitutionsService, useClass: InstitutionsService },
  ],
  exports: [IInstitutionsService],
})
export class InstitutionsModule {}
