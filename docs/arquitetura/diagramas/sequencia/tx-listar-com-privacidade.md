# Consultar transações com privacidade da mesada (UC-16, UC-17)

A privacidade é aplicada em duas etapas que precisam concordar:

1. **Linhas**: a função SQL `list_transactions` recebe quem está vendo e já descarta as transações do outro que só têm itens privados. Assim a paginação e o total ficam certos.
2. **Itens**: o `AllowancePrivacyPolicy` remove os itens privados das transações mistas e recalcula o valor exibido.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend (TransactionListPage)
    participant C as TransactionsController
    participant S as TransactionsService
    participant Rp as TransactionsRepository
    participant DB as Postgres
    participant P as AllowancePrivacyPolicy

    U->>W: abre a lista (competência, filtros, página)
    W->>C: GET /api/transactions?referenceMonth=2026-11&accountId=&type=&subcategoryId=&q=&page=1&limit=50
    C->>S: list(query, ctx)
    S->>Rp: list(query, viewerId = ctx.userId)
    Rp->>DB: rpc list_transactions(p_viewer_id, p_filters, p_page, p_limit)
    Note over DB: visível = conta do casal OU dono = viewer OU existe item não privado<br/>filtro por subcategoria privada só casa itens de contas do viewer
    DB-->>Rp: linhas da página (com itens e subcategorias) + total
    Rp-->>S: transações completas + total
    S->>P: redact(transações, viewerId)
    P->>P: dono da conta ≠ viewer → remove itens privados e recalcula o valor exibido
    P-->>S: transações visíveis
    S-->>C: PaginatedResponse<TransactionSummary>
    C-->>W: 200 { data }
    W-->>U: lista (a mesada do outro não aparece)
```

## Detalhe

`GET /api/transactions/:id` usa a mesma regra de linha: se a transação não é visível para quem pede, a resposta é **404**, como se não existisse. Depois o policy remove os itens privados e os anexos (UC-15).

## Por que duas etapas

A remoção de itens só no back-end (depois da consulta) estragaria a paginação: uma página de 50 poderia voltar com 47. E a regra só no SQL espalharia a privacidade por várias consultas. A divisão mantém a regra de "o que sai na resposta" numa classe única e testável, com o banco cuidando só de "quais linhas contam". Um teste de integração roda os mesmos cenários contra os dois.
