import type { CreatePersonBody, Person, UpdatePersonBody } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IPeopleRepository, type PersonData } from '../../repositories/i.people.repository.js';
import { IPeopleService } from '../i.people.service.js';

@Injectable()
export class PeopleService extends IPeopleService {
  private readonly repository: IPeopleRepository;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(repository: IPeopleRepository, idGenerator: IIdGenerator, clock: IClock) {
    super();
    this.repository = repository;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public list(): Promise<Person[]> {
    return this.repository.list();
  }

  public async create(body: CreatePersonBody, context: RequestContext): Promise<Person> {
    const id = this.idGenerator.generate();
    await this.repository.create(id, this.toData(body), this.audit(context));
    return this.get(id);
  }

  public async update(
    id: string,
    body: UpdatePersonBody,
    context: RequestContext,
  ): Promise<Person> {
    const current = await this.get(id);
    const updated = await this.repository.update(
      id,
      { ...this.toData(body), archived: body.archived ?? current.archived },
      body.updatedAt,
      this.audit(context),
    );
    if (!updated) throw new ConcurrentModificationException();
    return this.get(id);
  }

  public findByIds(ids: readonly string[]): Promise<Person[]> {
    return this.repository.findByIds(ids);
  }

  private async get(id: string): Promise<Person> {
    const [person] = await this.repository.findByIds([id]);
    if (!person) throw new EntityNotFoundException('a pessoa');
    return person;
  }

  /** O documento é guardado só com dígitos: CPF (11) ou CNPJ (14). */
  private toData(body: CreatePersonBody): PersonData {
    const document = body.document?.replace(/\D/g, '') || null;
    if (document !== null && document.length !== 11 && document.length !== 14) {
      throw new ValidationFailedException(['document: informe um CPF (11 dígitos) ou CNPJ (14)']);
    }
    return {
      name: body.name.trim(),
      document,
      pixKey: body.pixKey?.trim() || null,
      notes: body.notes?.trim() || null,
    };
  }

  private audit(context: RequestContext) {
    return { at: this.clock.nowIso(), by: context.userId };
  }
}
