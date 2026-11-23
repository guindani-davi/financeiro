# Sincronizar transações e aplicar regras (UC-21, UC-22)

Disparada pelo cron diário da Vercel, pelo botão "Sincronizar agora" ou pelo webhook `item/updated`. As três entradas chamam o mesmo `SyncService.syncConnection`.

```mermaid
sequenceDiagram
    autonumber
    participant T as Cron da Vercel / botão / webhook
    participant J as JobsController (@CronJob)
    participant S as SyncService
    participant PG as PluggyClient
    participant M as PluggyMapper
    participant R as RulesEngine
    participant Rp as Repositórios
    participant DB as Postgres

    T->>J: POST /api/jobs/open-finance-sync (Authorization: Bearer CRON_SECRET)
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

- **Janela**: desde a última sincronização menos 10 dias (os pendentes mudam nesse intervalo); na primeira, desde o `opening_balance_date` de cada conta (G10).
- **Uma conexão com erro não para as outras**: cada uma tem o seu `sync_run`.
- **Tempo**: no Hobby, a função tem até 300 s. Duas pessoas, cinco conexões e algumas centenas de transações cabem com folga; se não couber, o job passa a processar uma conexão por chamada.
- **Webhook**: `POST /api/webhooks/pluggy/:token`, com um token aleatório por usuário na URL (o Pluggy não assina os webhooks). Só dispara a sincronização da conexão; nunca confia no corpo.
