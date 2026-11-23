# Sincronizar transações e aplicar regras (UC-21, UC-22)

Disparada pelo cron diário da Vercel ou pelo botão "Sincronizar agora". As duas entradas chamam o mesmo fluxo (`OpenFinanceSyncService`). O webhook `item/updated` ficou para depois (ver abaixo).

```mermaid
sequenceDiagram
    autonumber
    participant T as Cron da Vercel / botão
    participant J as JobsController (@CronJob)
    participant S as SyncService
    participant PG as PluggyClient
    participant M as PluggyMapper
    participant R as RulesEngine
    participant Rp as Repositórios
    participant DB as Postgres

    T->>J: GET /api/jobs/open-finance-sync (Authorization: Bearer CRON_SECRET)
    J->>S: syncAll()
    loop cada conexão ativa
        S->>Rp: sync_runs: insert (started_at)
        S->>PG: auth (credenciais do dono, decifradas só em memória)
        S->>PG: GET /items/{id}
        alt consentimento vencido ou erro do item
            S->>Rp: conexão → status expired/error, sync_run com o erro
        else ok
            loop cada conta vinculada
                S->>PG: GET /v2/transactions?accountId&dateFrom&dateTo (segue o cursor)
                S->>M: toTransactionRows(transações, conta)
                M->>M: sinal do app (cartão invertido), competência (fatura), tipo sugerido pelo operationType, contraparte do Pix
                S->>R: apply(regras, novas)
                R-->>S: subcategoria / revisada, quando uma regra casa
                S->>Rp: rpc upsert_open_finance_transactions(conta, linhas)
                Rp->>DB: insert novas · update status/valor de pendentes · canceled para pendentes que sumiram
                opt conta de cartão
                    S->>PG: GET /bills?accountId
                    S->>Rp: upsert card_bills
                end
            end
            S->>Rp: conexão: last_synced_at, consent_expires_at
            S->>Rp: sync_runs: finished_at, contagens
        end
    end
```

## Detalhes

- **Janela**: na primeira vez, do dia **seguinte** ao `opening_balance_date` (o saldo inicial já inclui o próprio dia; G10). Depois, a última sincronização menos 10 dias, recuando até a transação pendente mais antiga da conta: uma pendente só sai da janela quando o banco a lança ou ela some (e vira `canceled`, G12).
- **Divergência de saldo (G10)**: depois de importar, o saldo do app é comparado com o do banco. A diferença fica no `sync_runs.counts.divergences` e aparece na tela da conexão.
- **Item com erro ou consentimento vencido**: a conexão vira `error`/`expired`, com a mensagem em `last_error`, e nada é importado.
- **Uma conexão com erro não para as outras**: cada uma tem o seu `sync_run`.
- **Tempo**: no Hobby, a função tem até 300 s. Duas pessoas, cinco conexões e algumas centenas de transações cabem com folga; se não couber, o job passa a processar uma conexão por chamada.
- **Webhook (adiado)**: o Pluggy espera resposta rápida e a sincronização pode levar mais que isso; sem fila, a função da Vercel teria de responder antes de terminar. Como o Meu Pluggy atualiza os bancos uma vez por dia, o cron diário cobre o caso. O `webhook_token` da conexão continua reservado para quando valer a pena.
- **Pagamento de fatura e faturas (`/bills`)**: o tipo `card_bill_payment` já é sugerido; as faturas e o casamento com o pagamento chegam no PR 6.
