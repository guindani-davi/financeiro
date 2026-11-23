import type { CreateInstitutionBody, Institution, UpdateInstitutionBody } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { InstitutionArchivedException } from '../../exceptions/institution-archived/institution-archived.exception.js';
import { IInstitutionsRepository } from '../../repositories/i.institutions.repository.js';
import { IInstitutionsService } from '../i.institutions.service.js';

const ENTITY = 'a instituição';

@Injectable()
export class InstitutionsService extends IInstitutionsService {
  private readonly repository: IInstitutionsRepository;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IInstitutionsRepository,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public list(): Promise<Institution[]> {
    return this.repository.list();
  }

  public async getById(id: Institution['id']): Promise<Institution> {
    const institution = await this.repository.findById(id);
    if (!institution) {
      throw new EntityNotFoundException(ENTITY);
    }
    return institution;
  }

  public async getActiveById(id: Institution['id']): Promise<Institution> {
    const institution = await this.getById(id);
    if (!institution.isActive()) {
      throw new InstitutionArchivedException();
    }
    return institution;
  }

  public create(body: CreateInstitutionBody, context: RequestContext): Promise<Institution> {
    return this.repository.create(
      { id: this.idGenerator.generate(), name: body.name.trim() },
      context.userId,
    );
  }

  public async update(
    id: Institution['id'],
    body: UpdateInstitutionBody,
    context: RequestContext,
  ): Promise<Institution> {
    const updated = await this.repository.update(
      id,
      {
        ...(body.name !== undefined && { name: body.name.trim() }),
        ...(body.archived !== undefined && {
          archivedAt: body.archived ? this.clock.now() : null,
        }),
      },
      body.updatedAt,
      context.userId,
    );
    if (updated) {
      return updated;
    }
    await this.getById(id); // 404 se não existe; senão, outra pessoa alterou antes
    throw new ConcurrentModificationException();
  }
}
