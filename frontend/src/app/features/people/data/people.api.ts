import { inject, Injectable } from '@angular/core';
import type { CreatePersonBody, Person, UpdatePersonBody } from '@financeiro/shared';
import type { Observable } from 'rxjs';
import { ApiClient } from '../../../core/http/api-client';

/** Rotas /api/people (UC-40). */
@Injectable({ providedIn: 'root' })
export class PeopleApi {
  private readonly api = inject(ApiClient);

  public list(): Observable<Person[]> {
    return this.api.get<Person[]>('/people');
  }

  public create(body: CreatePersonBody): Observable<Person> {
    return this.api.post<Person>('/people', body);
  }

  public update(id: string, body: UpdatePersonBody): Observable<Person> {
    return this.api.patch<Person>(`/people/${id}`, body);
  }
}
