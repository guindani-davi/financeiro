import { inject, Injectable } from '@angular/core';
import type {
  Account,
  CreateInvestmentMovementBody,
  InvestmentAccountDetail,
  InvestmentMovement,
  InvestmentSnapshot,
  InvestmentsOverview,
  SafeUser,
  SaveInvestmentSnapshotBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';
import { ApiClient } from '../../../core/http/api-client';

/** Rotas /api/investments (UC-50 a UC-52) e /api/accounts (nomes das contas). */
@Injectable({ providedIn: 'root' })
export class InvestmentsApi {
  private readonly api = inject(ApiClient);

  /** Só os campos de dados (sem os métodos do modelo). */
  public listAccounts(): Observable<Account[]> {
    return this.api.get<Account[]>('/accounts');
  }

  /** Nomes dos donos, para agrupar as contas nos seletores. */
  public listUsers(): Observable<SafeUser[]> {
    return this.api.get<SafeUser[]>('/users');
  }

  /** Renomeia a caixinha: troca só o apelido da conta (PATCH /accounts/:id). */
  public renameAccount(
    accountId: string,
    nickname: string,
    updatedAt: Account['updatedAt'],
  ): Observable<Account> {
    return this.api.patch<Account>(`/accounts/${accountId}`, { nickname, updatedAt });
  }

  public overview(): Observable<InvestmentsOverview> {
    return this.api.get<InvestmentsOverview>('/investments');
  }

  public detail(accountId: string): Observable<InvestmentAccountDetail> {
    return this.api.get<InvestmentAccountDetail>(`/investments/${accountId}`);
  }

  public saveSnapshot(
    accountId: string,
    body: SaveInvestmentSnapshotBody,
  ): Observable<InvestmentSnapshot> {
    return this.api.post<InvestmentSnapshot>(`/investments/${accountId}/snapshots`, body);
  }

  public deleteSnapshot(accountId: string, snapshotId: string): Observable<void> {
    return this.api.delete(`/investments/${accountId}/snapshots/${snapshotId}`);
  }

  public createMovement(
    accountId: string,
    body: CreateInvestmentMovementBody,
  ): Observable<InvestmentMovement> {
    return this.api.post<InvestmentMovement>(`/investments/${accountId}/movements`, body);
  }

  public archiveMovement(accountId: string, movementId: string): Observable<void> {
    return this.api.delete(`/investments/${accountId}/movements/${movementId}`);
  }
}
