import type { Routes } from '@angular/router';
import { IRulesApi } from './data/i.rules.api';
import { RulesHttpApi } from './data/implementations/rules.http-api';
import { RulesStore } from './state/rules.store';

export const RULES_ROUTES: Routes = [
  {
    path: '',
    providers: [{ provide: IRulesApi, useClass: RulesHttpApi }, RulesStore],
    children: [
      {
        path: '',
        title: 'Regras · Financeiro',
        loadComponent: () => import('./pages/rule-list/rule-list').then((m) => m.RuleList),
      },
      {
        path: 'new',
        title: 'Nova regra · Financeiro',
        loadComponent: () => import('./pages/rule-form/rule-form').then((m) => m.RuleForm),
      },
      {
        path: ':ruleId',
        title: 'Regra · Financeiro',
        loadComponent: () => import('./pages/rule-form/rule-form').then((m) => m.RuleForm),
      },
    ],
  },
];
