import type { Rule } from '../models/rule.model.js';

export interface CreateRuleBody {
  name: Rule['name'];
  priority: Rule['priority'];
  isActive: Rule['isActive'];
  conditions: Rule['conditions'];
  actions: Rule['actions'];
}

export interface UpdateRuleBody extends CreateRuleBody {
  /** `true` exclui (arquiva) a regra. */
  archived?: boolean;
  updatedAt: Rule['updatedAt'];
}

/** Resultado de "Aplicar regras" na caixa de entrada. */
export interface ApplyRulesResponse {
  /** Quantas importadas ganharam tipo e/ou subcategoria. */
  classified: number;
  /** Dessas, quantas já saíram da caixa de entrada. */
  reviewed: number;
}
