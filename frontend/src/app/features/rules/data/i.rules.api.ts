import type {
  Account,
  ApplyRulesResponse,
  Category,
  Commitment,
  CreateRuleBody,
  Rule,
  UpdateRuleBody,
} from '@financeiro/shared';
import type { Observable } from 'rxjs';

/** Rotas /api/rules e os dados de apoio do formulário (contas e categorias). */
export abstract class IRulesApi {
  public abstract list(): Observable<Rule[]>;

  public abstract create(body: CreateRuleBody): Observable<Rule>;

  public abstract update(id: Rule['id'], body: UpdateRuleBody): Observable<Rule>;

  /** Aplica as regras à caixa de entrada de quem pede. */
  public abstract apply(): Observable<ApplyRulesResponse>;

  public abstract listAccounts(): Observable<Account[]>;

  public abstract listCategories(): Observable<Category[]>;

  /** Para a ação "ligar ao compromisso". */
  public abstract listCommitments(): Observable<Commitment[]>;
}
