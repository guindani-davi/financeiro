import { inject, Service, signal } from '@angular/core';
import { CardCompetence, type CardCompetenceSetting } from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../http/api-client';

/**
 * Em que mês as compras dos cartões do usuário contam (Configurações › Cartões, UC-18). O
 * formulário de lançamento usa para mostrar "conta em ..."; quem grava a competência é o servidor.
 */
@Service()
export class CardCompetenceService {
  private readonly api = inject(ApiClient);
  private loading: Promise<void> | null = null;

  public readonly mode = signal<CardCompetence>(CardCompetence.DUE_MONTH);

  /** Traz a escolha uma vez; sem rede, fica o padrão (só muda a dica do formulário). */
  public load(): Promise<void> {
    this.loading ??= firstValueFrom(
      this.api.get<CardCompetenceSetting>('/users/me/card-competence'),
    ).then(
      (setting) => this.mode.set(setting.mode),
      () => {
        this.loading = null;
      },
    );
    return this.loading;
  }

  /** Salva; o servidor recalcula a competência dos lançamentos dos cartões do usuário. */
  public async save(mode: CardCompetence): Promise<void> {
    const saved = await firstValueFrom(
      this.api.put<CardCompetenceSetting>('/users/me/card-competence', { mode }),
    );
    this.mode.set(saved.mode);
  }
}
