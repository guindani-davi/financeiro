# Ver painel do mês, versão simples (UC-60)

Os totais são calculados no banco por uma função `stable` que devolve só números, agrupados por subcategoria e dono. O back-end junta a mesada do outro numa linha só antes de responder.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend (DashboardPage)
    participant C as DashboardController
    participant S as DashboardService
    participant Rp as DashboardRepository
    participant DB as Postgres
    participant P as AllowancePrivacyPolicy

    U->>W: abre o painel (mês atual)
    W->>C: GET /api/dashboard?referenceMonth=2026-11
    C->>S: getMonth(referenceMonth, ctx)
    par totais do mês
        S->>Rp: monthTotals(referenceMonth)
        Rp->>DB: rpc get_month_totals(p_reference_month)
        DB-->>Rp: linhas (kind, categoria, subcategoria, is_private, owner_id, total_cents)
    and saldos
        S->>Rp: accountBalances()
        Rp->>DB: rpc get_account_balances()
        DB-->>Rp: (account_id, balance_cents)
    end
    S->>P: summarize(linhas, viewerId)
    P->>P: privadas de outro dono → uma linha "Mesada — {nome}" com a soma
    P-->>S: linhas visíveis
    S->>S: receitas, despesas, saldo do mês, despesas por categoria
    S-->>C: MonthDashboard
    C-->>W: 200 { data }
    W-->>U: painel
```

Os totais de receita e despesa **incluem** a mesada do outro (só sem detalhe), para o saldo do mês do casal ficar correto.
