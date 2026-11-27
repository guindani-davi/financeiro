import { computed, inject, Injectable } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type {
  ApplyRulesResponse,
  CategoryKind,
  CreateRuleBody,
  Rule,
  Subcategory,
  UpdateRuleBody,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { IRulesApi } from '../data/i.rules.api';

export interface SubcategoryChoice {
  readonly subcategory: Subcategory;
  readonly categoryName: string;
  readonly kind: CategoryKind;
}

/** Configurações › Regras: a lista, o formulário e os dados de apoio. */
@Injectable()
export class RulesStore {
  private readonly api = inject(IRulesApi);
  private readonly rulesResource = rxResource({ stream: () => this.api.list() });
  private readonly accountsResource = rxResource({ stream: () => this.api.listAccounts() });
  private readonly categoriesResource = rxResource({ stream: () => this.api.listCategories() });
  private readonly commitmentsResource = rxResource({ stream: () => this.api.listCommitments() });

  public readonly rules = computed(() => this.rulesResource.value() ?? []);
  public readonly isLoading = this.rulesResource.isLoading;
  public readonly loadError = this.rulesResource.error;
  public readonly accounts = computed(() =>
    (this.accountsResource.value() ?? []).filter((account) => account.isActive()),
  );

  /** Subcategorias ativas de despesa e receita, com o nome da categoria. */
  public readonly subcategories = computed<SubcategoryChoice[]>(() =>
    (this.categoriesResource.value() ?? [])
      .filter((category) => category.isActive())
      .flatMap((category) =>
        category.subcategories
          .filter((subcategory) => subcategory.archivedAt === null)
          .map((subcategory) => ({
            subcategory,
            categoryName: category.name,
            kind: category.kind,
          })),
      ),
  );

  /** Compromissos ativos, para "ligar ao compromisso". */
  public readonly commitments = computed(() =>
    (this.commitmentsResource.value() ?? []).filter((commitment) => !commitment.archived),
  );

  public commitmentName(id: string | null): string {
    return (
      (this.commitmentsResource.value() ?? []).find((item) => item.id === id)?.name ?? 'Compromisso'
    );
  }

  public rule(id: string): Rule | undefined {
    return this.rules().find((rule) => rule.id === id);
  }

  public accountName(id: string | null): string {
    return this.accounts().find((account) => account.id === id)?.nickname ?? 'Conta';
  }

  public subcategoryName(id: string | null): string {
    const choice = this.subcategories().find((item) => item.subcategory.id === id);
    return choice ? `${choice.categoryName} › ${choice.subcategory.name}` : 'Subcategoria';
  }

  public async create(body: CreateRuleBody): Promise<Rule> {
    const created = await firstValueFrom(this.api.create(body));
    this.rulesResource.reload();
    return created;
  }

  public async update(id: string, body: UpdateRuleBody): Promise<Rule> {
    const updated = await firstValueFrom(this.api.update(id, body));
    this.rulesResource.reload();
    return updated;
  }

  public apply(): Promise<ApplyRulesResponse> {
    return firstValueFrom(this.api.apply());
  }

  public reload(): void {
    this.rulesResource.reload();
  }
}
