import type { ApplyRulesResponse, Rule } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';
import type { CreateRuleBodyDTO, UpdateRuleBodyDTO } from '../dtos/rule.dtos.js';

export abstract class IRulesController {
  public abstract list(context: RequestContext): Promise<Rule[]>;

  public abstract create(body: CreateRuleBodyDTO, context: RequestContext): Promise<Rule>;

  public abstract update(
    id: string,
    body: UpdateRuleBodyDTO,
    context: RequestContext,
  ): Promise<Rule>;

  public abstract apply(context: RequestContext): Promise<ApplyRulesResponse>;
}
