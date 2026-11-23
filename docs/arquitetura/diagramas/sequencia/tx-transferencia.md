# Registrar transferência entre contas (UC-14)

Uma transferência são duas transações do tipo `transfer` com o mesmo `transfer_id`. As duas pontas nascem, mudam e são arquivadas juntas, sempre por uma função SQL.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend (TransferFormPage)
    participant C as TransfersController
    participant S as TransfersService
    participant AS as AccountsService
    participant Rp as TransfersRepository
    participant DB as Postgres

    U->>W: origem, destino, data, valor, descrição
    W->>C: POST /api/transfers { fromAccountId, toAccountId, date, referenceMonth, amountCents, description }
    C->>S: create(dto, ctx)
    S->>AS: findByIds([origem, destino])
    AS-->>S: contas
    alt contas iguais, alguma arquivada ou data antes do saldo inicial de alguma
        S-->>W: 422 (exceção de domínio)
    end
    Note over S: G1: transferências podem ser feitas por qualquer um dos dois
    S->>S: transfer_id + ids das duas pontas, saída = -valor, entrada = +valor
    S->>Rp: create(saída, entrada)
    Rp->>DB: rpc create_transfer(p_outgoing, p_incoming, p_audit)
    DB->>DB: insere as duas, confere: mesmo transfer_id, valores opostos, contas diferentes
    DB-->>Rp: transfer_id
    Rp-->>S: Transfer (as duas pontas)
    S-->>C: Transfer
    C-->>W: 201 { data }
```

## Edição e exclusão

- `PUT /api/transfers/:transferId` (com o `updatedAt` lido de qualquer ponta) chama `update_transfer`, que atualiza **as duas** pontas ou nenhuma.
- `DELETE /api/transfers/:transferId?updatedAt=...` arquiva as duas num comando só (as pontas têm o mesmo `updated_at`).
- Na lista de transações, cada ponta aparece na sua conta. O detalhe de uma ponta mostra a outra e leva para a edição da transferência.
