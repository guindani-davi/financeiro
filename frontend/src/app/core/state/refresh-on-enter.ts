import { inject, type ProviderToken } from '@angular/core';
import type { CanActivateFn } from '@angular/router';

/** Store que sabe buscar de novo o que mostra. */
export interface Refreshable {
  refresh(): void;
}

/**
 * Atualiza os stores ao entrar na tela. Os stores ficam nos `providers` da rota da área e vivem a
 * sessão inteira; sem isto, o que outra tela gravou (uma conta nova, um lançamento) só apareceria
 * depois de recarregar a página. Roda no injetor da rota, então enxerga os stores da área.
 */
export function refreshOnEnter(...stores: ProviderToken<Refreshable>[]): CanActivateFn {
  return () => {
    for (const store of stores) inject(store).refresh();
    return true;
  };
}
