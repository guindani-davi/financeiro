import { Component, computed, input } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';

/** Mostra o primeiro erro de validação do campo, depois que o usuário passou por ele. */
@Component({
  selector: 'app-field-error',
  template: `
    @if (message(); as text) {
      <p class="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">{{ text }}</p>
    }
  `,
})
export class FieldError {
  public readonly field = input.required<FieldTree<unknown>>();

  protected readonly message = computed(() => {
    const state = this.field()();
    if (!state.touched() || state.valid()) {
      return null;
    }
    return state.errors()[0]?.message ?? 'Valor inválido.';
  });
}
