# Job diário do planejamento (UC-31, UC-38, UC-64)

Disparado pelo cron da Vercel às 7h de São Paulo (`0 10 * * *`). É o único cron do app desde a virada para o manual (2026-11-30). Entrou no PR 2 da fase 3 só com a geração de ocorrências; os avisos chegaram no PR 6, e o aviso de retrato das caixinhas (UC-64), na fase 6.

```mermaid
sequenceDiagram
    autonumber
    participant T as Cron da Vercel
    participant J as PlanningJobsController (CronSecretGuard)
    participant C as CommitmentsService
    participant N as NotificationsService
    participant K as CardsService
    participant I as InvestmentsService
    participant E as IEmailService (Resend)
    participant Rp as Repositórios
    participant DB as Postgres

    T->>J: GET /api/jobs/daily-planning (Authorization: Bearer CRON_SECRET)
    J->>C: runDailyPlanning()
    C->>Rp: rpc ensure_commitment_occurrences(mês atual, mês seguinte)
    Rp->>DB: insert das que faltam · previsto das ainda previstas
    J->>N: runDaily()
    N->>Rp: ocorrências previstas a vencer, vencidas e a informar
    N->>K: faturas fechadas com saldo, a vencer em até 3 dias
    K->>Rp: rpc get_card_months(cartão)
    Note over K: fechamento, vencimento e quanto foi pago calculados no back-end
    N->>I: caixinhas sem retrato no mês (e no mês anterior, até o dia 5)
    loop cada aviso candidato, por destinatário
        N->>Rp: insert notifications on conflict (user_id, type, reference_key) do nothing
    end
    N->>Rp: resolved_at nos avisos cujo assunto se resolveu (ocorrência paga, fatura quitada, retrato registrado)
    loop cada usuário com avisos novos que quer por e-mail
        N->>E: e-mail-resumo (títulos e links; nada privado, G20)
        N->>Rp: emailed_at
    end
    J-->>T: 200 { occurrencesCreated, notificationsCreated, emailsSent }
```

## Detalhes

- **Idempotente**: as ocorrências são únicas por `(commitment_id, reference_month)` e os avisos por `(user_id, type, reference_key)`. Rodar de novo no mesmo dia não cria nem manda nada repetido.
- **Datas**: "hoje" e "atrasada" usam o dia de São Paulo (`IClock`).
- **Retrato da caixinha** (`investment_snapshot_missing`, UC-64): só no **último dia do mês**, um aviso por caixinha ativa sem retrato naquele mês (`reference_key` = `{conta}:{AAAA-MM}`), para o dono (os dois, se for do casal). Resolve quando um retrato do mês é registrado; o do mês anterior continua aberto até o dia 5.
- **Falha no e-mail**: o aviso continua na central sem `emailed_at`; o próximo job tenta de novo só para esses.
- **Abrir um mês** na tela Contas da casa chama a mesma geração para aquele mês (G18): um mês futuro distante aparece completo sem esperar o job.
