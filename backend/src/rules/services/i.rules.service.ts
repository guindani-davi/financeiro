import type { ApplyRulesResponse, CreateRuleBody, Rule, UpdateRuleBody } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { EngineRule } from '../engine/rules.engine.js';

/**
 * Regras automáticas (UC-22, UC-24). Do casal, exceto as que levam a uma subcategoria privada:
 * essas só aparecem e valem para quem as criou (as dos outros respondem 404).
 */
export abstract class IRulesService {
  public abstract list(context: RequestContext): Promise<Rule[]>;

  public abstract create(body: CreateRuleBody, context: RequestContext): Promise<Rule>;

  public abstract update(id: string, body: UpdateRuleBody, context: RequestContext): Promise<Rule>;

  /** Aplica as regras às importadas ainda sem itens da caixa de entrada de quem pede. */
  public abstract applyToInbox(context: RequestContext): Promise<ApplyRulesResponse>;

  /** Regras ativas, de todos, prontas para o motor (a sincronização usa). */
  public abstract engineRules(): Promise<EngineRule[]>;
}
