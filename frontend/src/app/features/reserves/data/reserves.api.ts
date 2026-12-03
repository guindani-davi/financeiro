import { inject, Injectable } from '@angular/core';
import type {
  Account,
  AddReserveLinkBody,
  AllocationCandidate,
  AllowanceAllocation,
  CreateAllowanceAllocationBody,
  CreateReserveBody,
  EndReserveLinkBody,
  ReserveSummary,
  SafeUser,
  UpdateReserveBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';
import { ApiClient } from '../../../core/http/api-client';

/** Rotas /api/reserves (UC-53, UC-54) e /api/allowances/allocations (UC-37). */
@Injectable({ providedIn: 'root' })
export class ReservesApi {
  private readonly api = inject(ApiClient);

  /** Só os campos de dados (sem os métodos do modelo). */
  public listAccounts(): Observable<Account[]> {
    return this.api.get<Account[]>('/accounts');
  }

  /** Nomes dos donos, para agrupar as contas nos seletores. */
  public listUsers(): Observable<SafeUser[]> {
    return this.api.get<SafeUser[]>('/users');
  }

  public list(): Observable<ReserveSummary[]> {
    return this.api.get<ReserveSummary[]>('/reserves');
  }

  public create(body: CreateReserveBody): Observable<ReserveSummary> {
    return this.api.post<ReserveSummary>('/reserves', body);
  }

  public update(id: string, body: UpdateReserveBody): Observable<ReserveSummary> {
    return this.api.patch<ReserveSummary>(`/reserves/${id}`, body);
  }

  public addLink(id: string, body: AddReserveLinkBody): Observable<ReserveSummary> {
    return this.api.post<ReserveSummary>(`/reserves/${id}/links`, body);
  }

  public endLink(id: string, linkId: string, body: EndReserveLinkBody): Observable<ReserveSummary> {
    return this.api.patch<ReserveSummary>(`/reserves/${id}/links/${linkId}`, body);
  }

  public allocationCandidates(): Observable<AllocationCandidate[]> {
    return this.api.get<AllocationCandidate[]>('/allowances/allocations/candidates');
  }

  public allocate(body: CreateAllowanceAllocationBody): Observable<AllowanceAllocation> {
    return this.api.post<AllowanceAllocation>('/allowances/allocations', body);
  }

  public undoAllocation(id: string): Observable<void> {
    return this.api.delete(`/allowances/allocations/${id}`);
  }
}
