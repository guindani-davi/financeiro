# Lançar transação manual com itens (UC-12, UC-13)

Criação e edição usam o mesmo caminho: o service valida as regras de negócio e uma função SQL grava a transação e os itens de uma vez. Autenticação e validação do DTO seguem o [fluxo padrão](requisicao-padrao.md) e foram omitidas.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend (TransactionFormPage)
    participant C as TransactionsController
    participant S as TransactionsService
    participant AS as AccountsService
    participant CS as CategoriesService
    participant Rp as TransactionsRepository
    participant DB as Postgres

    U->>W: preenche conta, tipo, data, valor e itens
    W->>W: confere se a soma dos itens bate (só avisa, quem decide é a API)
    W->>C: POST /api/transactions { accountId, type, date, referenceMonth, amountCents, description, items[] }
    C->>S: create(dto, ctx)
    S->>AS: findById(accountId)
    AS-->>S: conta (dono, tipo, arquivada, saldo inicial)
    alt conta arquivada, data antes do saldo inicial ou ctx.userId não pode alterar (G1)
        S-->>W: 422 / 403 (exceção de domínio)
    end
    S->>CS: findSubcategories(ids dos itens)
    CS-->>S: subcategorias (tipo, privada, arquivada)
    alt subcategoria de outro tipo ou arquivada, item privado em conta do casal, soma diferente do valor
        S-->>W: 422 (exceção de domínio com a chave da regra)
    end
    S->>S: aplica o sinal pelo tipo (G3), gera ids (UUID v7) e auditoria (IClock)
    S->>Rp: createWithItems(transação, itens)
    Rp->>DB: rpc create_transaction_with_items(p_transaction, p_items, p_audit)
    DB->>DB: insere transação e itens, confere a soma (rede de segurança)
    alt regra violada no banco (P0001 + chave)
        DB-->>Rp: erro
        Rp-->>W: 422 (chave → exceção de domínio)
    else ok
        DB-->>Rp: id
        Rp-->>S: transação com itens
        S-->>C: TransactionDetail
        C-->>W: 201 { data }
        W-->>U: volta para a lista com o lançamento novo
    end
```

## Edição

- `PUT /api/transactions/:id` com o mesmo corpo mais o `updatedAt` lido.
- A função `update_transaction_with_items` atualiza a transação **só se** o `updated_at` for o mesmo (*optimistic locking*), apaga os itens antigos e insere os novos, tudo numa transação.
- Nenhuma linha atualizada → `ConcurrentModificationException` (409).
- A permissão (G1) é checada na conta **atual** da transação e, se ela mudar de conta, também na nova.

## Exclusão

`DELETE /api/transactions/:id?updatedAt=...` arquiva a transação (`archived_at`). Os itens ficam como estão (o arquivamento da transação já os tira de todas as contas).
