import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomainExceptionCode, type Rule } from '@financeiro/shared';
import { ApiError, errorMessageOf } from '../../../../core/http/api-error';
import { SettingsNav } from '../../../../layout/settings-nav/settings-nav';
import { actionsText, conditionsText } from '../../rule-labels';
import { RulesStore } from '../../state/rules.store';

/** Configurações › Regras (UC-24): lista, ativar/desativar, excluir e aplicar à caixa de entrada. */
@Component({
  selector: 'app-rule-list',
  imports: [SettingsNav, RouterLink],
  templateUrl: './rule-list.html',
})
export class RuleList {
  protected readonly store = inject(RulesStore);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected conditions(rule: Rule): string {
    return conditionsText(rule, (id) => this.store.accountName(id));
  }

  protected actions(rule: Rule): string {
    return actionsText(
      rule,
      (id) => this.store.subcategoryName(id),
      (id) => this.store.commitmentName(id),
    );
  }

  protected setActive(rule: Rule, isActive: boolean): Promise<void> {
    return this.run(async () => {
      await this.store.update(rule.id, { ...this.editable(rule), isActive });
    });
  }

  protected archive(rule: Rule): Promise<void> {
    if (!window.confirm(`Excluir a regra "${rule.name}"? O que ela já classificou continua.`)) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await this.store.update(rule.id, { ...this.editable(rule), archived: true });
    });
  }

  protected apply(): Promise<void> {
    return this.run(async () => {
      const { classified, reviewed } = await this.store.apply();
      this.notice.set(
        classified === 0
          ? 'Nenhum lançamento da caixa de entrada casou com as regras.'
          : `${classified} classificado(s); ${reviewed} já saíram da caixa de entrada.`,
      );
    });
  }

  private editable(rule: Rule) {
    return {
      name: rule.name,
      priority: rule.priority,
      isActive: rule.isActive,
      conditions: rule.conditions,
      actions: rule.actions,
      updatedAt: rule.updatedAt,
    };
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessageOf(error));
      if (error instanceof ApiError && error.is(DomainExceptionCode.CONCURRENT_MODIFICATION)) {
        this.store.reload();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
