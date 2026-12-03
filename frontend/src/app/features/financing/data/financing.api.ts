import { inject, Injectable } from '@angular/core';
import type {
  Account,
  CreateFinancingPrepaymentBody,
  FinancingPaymentCandidate,
  FinancingSummary,
  SafeUser,
  SaveFinancingContractBody,
  SaveFinancingInstallmentBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';
import { ApiClient } from '../../../core/http/api-client';

/** Rotas /api/financing (UC-55, UC-56) e /api/accounts. As escritas devolvem a tela atualizada. */
@Injectable({ providedIn: 'root' })
export class FinancingApi {
  private readonly api = inject(ApiClient);

  /** Só os campos de dados (sem os métodos do modelo). */
  public listAccounts(): Observable<Account[]> {
    return this.api.get<Account[]>('/accounts');
  }

  /** Nomes dos donos, para agrupar as contas nos seletores. */
  public listUsers(): Observable<SafeUser[]> {
    return this.api.get<SafeUser[]>('/users');
  }

  public summary(accountId: string): Observable<FinancingSummary> {
    return this.api.get<FinancingSummary>(`/financing/${accountId}`);
  }

  public saveContract(
    accountId: string,
    body: SaveFinancingContractBody,
  ): Observable<FinancingSummary> {
    return this.api.put<FinancingSummary>(`/financing/${accountId}/contract`, body);
  }

  public createInstallment(
    accountId: string,
    body: SaveFinancingInstallmentBody,
  ): Observable<FinancingSummary> {
    return this.api.post<FinancingSummary>(`/financing/${accountId}/installments`, body);
  }

  public updateInstallment(
    accountId: string,
    installmentId: string,
    body: SaveFinancingInstallmentBody,
  ): Observable<FinancingSummary> {
    return this.api.put<FinancingSummary>(
      `/financing/${accountId}/installments/${installmentId}`,
      body,
    );
  }

  /** A tela é recarregada depois (o DELETE não traz o corpo aqui). */
  public deleteInstallment(accountId: string, installmentId: string): Observable<void> {
    return this.api.delete(`/financing/${accountId}/installments/${installmentId}`);
  }

  public createPrepayment(
    accountId: string,
    body: CreateFinancingPrepaymentBody,
  ): Observable<FinancingSummary> {
    return this.api.post<FinancingSummary>(`/financing/${accountId}/prepayments`, body);
  }

  /** A tela é recarregada depois (o DELETE não traz o corpo aqui). */
  public archivePrepayment(accountId: string, prepaymentId: string): Observable<void> {
    return this.api.delete(`/financing/${accountId}/prepayments/${prepaymentId}`);
  }

  public paymentCandidates(
    accountId: string,
    dueDate: string,
    totalCents: number,
  ): Observable<FinancingPaymentCandidate[]> {
    return this.api.get<FinancingPaymentCandidate[]>(
      `/financing/${accountId}/payment-candidates?dueDate=${dueDate}&totalCents=${totalCents}`,
    );
  }
}
