# Diagrama de casos de uso

> Rascunho · 2026-11-16 · Fonte: [especificação](../../especificacao.md), seção 5.
> Notação (flowchart Mermaid): **retângulo** = ator · **elipse** = caso de uso · **caixa** = fronteira do sistema · linha tracejada = `«include»`/`«extend»`.

## Atores

| Ator | Descrição |
|---|---|
| **Usuário** | Davi ou a noiva. Os dois têm as mesmas permissões; o que muda é a visibilidade da mesada do outro. |
| **Agendador** | Vercel Cron, que dispara os jobs diários. |
| **Pluggy** | Provedor de Open Finance (sistema externo). |
| **Resend** | Serviço de e-mail (sistema externo). |

## Visão geral por módulo

```mermaid
flowchart LR
    U[Usuário]
    A[Agendador]
    P[Pluggy]
    R[Resend]

    subgraph SYS[Controle Financeiro]
        M1([Autenticação])
        M2([Contas e transações])
        M3([Open Finance])
        M4([Planejamento])
        M5([Terceiros e benefícios])
        M6([Patrimônio])
        M7([Relatórios e configurações])
    end

    U --- M1
    U --- M2
    U --- M3
    U --- M4
    U --- M5
    U --- M6
    U --- M7
    A --- M3
    A --- M4
    M3 --- P
    M1 --- R
    M4 --- R
```

## UC-AUTH — Autenticação

```mermaid
flowchart LR
    U[Usuário]
    R[Resend]

    subgraph SYS[Controle Financeiro]
        UC01([UC-01 Entrar])
        UC02([UC-02 Renovar sessão])
        UC03([UC-03 Sair])
        UC04([UC-04 Solicitar redefinição de senha])
        UC05([UC-05 Redefinir senha])
        UC06([UC-06 Ver e encerrar sessões])
    end

    U --- UC01
    U --- UC02
    U --- UC03
    U --- UC04
    U --- UC05
    U --- UC06
    UC04 --- R
```

## UC-CORE — Contas e transações

```mermaid
flowchart LR
    U[Usuário]

    subgraph SYS[Controle Financeiro]
        UC10([UC-10 Gerenciar instituições e contas])
        UC11([UC-11 Gerenciar categorias e subcategorias])
        UC12([UC-12 Lançar transação manual])
        UC13([UC-13 Dividir transação em itens])
        UC14([UC-14 Registrar transferência entre contas])
        UC15([UC-15 Anexar comprovante])
        UC16([UC-16 Consultar transações])
        UC17([UC-17 Aplicar privacidade da mesada])
        UC18([UC-18 Gerenciar faturas e parcelamentos])
    end

    U --- UC10
    U --- UC11
    U --- UC12
    U --- UC14
    U --- UC15
    U --- UC16
    U --- UC18
    UC12 -. include .-> UC13
    UC16 -. include .-> UC17
```

## UC-OF — Open Finance e revisão

```mermaid
flowchart LR
    U[Usuário]
    A[Agendador]
    P[Pluggy]

    subgraph SYS[Controle Financeiro]
        UC20([UC-20 Conectar conta via Open Finance])
        UC21([UC-21 Sincronizar transações])
        UC22([UC-22 Aplicar regras automáticas])
        UC23([UC-23 Revisar caixa de entrada])
        UC24([UC-24 Gerenciar regras])
        UC25([UC-25 Casar transferências e faturas])
        UC26([UC-26 Ver log de sincronização])
    end

    U --- UC20
    U --- UC23
    U --- UC24
    U --- UC26
    A --- UC21
    U --- UC21
    UC20 --- P
    UC21 --- P
    UC21 -. include .-> UC22
    UC21 -. include .-> UC25
    UC23 -. extend .-> UC24
```

## UC-PLAN — Planejamento

```mermaid
flowchart LR
    U[Usuário]
    A[Agendador]
    R[Resend]

    subgraph SYS[Controle Financeiro]
        UC30([UC-30 Gerenciar compromissos recorrentes])
        UC31([UC-31 Gerar ocorrências do mês])
        UC32([UC-32 Vincular pagamento a ocorrência])
        UC33([UC-33 Definir orçamento])
        UC34([UC-34 Alternar modo Normal/Emergência])
        UC35([UC-35 Acompanhar previsto x realizado])
        UC36([UC-36 Gerenciar mesadas])
        UC37([UC-37 Destinar sobra da mesada a reserva])
        UC38([UC-38 Enviar lembretes e avisos])
    end

    U --- UC30
    U --- UC32
    U --- UC33
    U --- UC34
    U --- UC35
    U --- UC36
    U --- UC37
    A --- UC31
    A --- UC38
    UC38 --- R
```

## UC-TERC — Terceiros e benefícios

```mermaid
flowchart LR
    U[Usuário]

    subgraph SYS[Controle Financeiro]
        UC40([UC-40 Gerenciar pessoas])
        UC41([UC-41 Ratear item com pessoas])
        UC42([UC-42 Registrar reembolso])
        UC43([UC-43 Dar baixa em valor não reembolsado])
        UC44([UC-44 Consultar valores a receber])
        UC45([UC-45 Registrar benefício Caju])
        UC46([UC-46 Registrar estorno ou cashback])
    end

    U --- UC40
    U --- UC41
    U --- UC42
    U --- UC44
    U --- UC45
    U --- UC46
    UC43 -. extend .-> UC42
```

## UC-PAT — Patrimônio

```mermaid
flowchart LR
    U[Usuário]

    subgraph SYS[Controle Financeiro]
        UC50([UC-50 Registrar aporte ou resgate])
        UC51([UC-51 Registrar saldo de investimento])
        UC52([UC-52 Consultar rendimento])
        UC53([UC-53 Gerenciar reservas])
        UC54([UC-54 Vincular contas a reserva])
        UC55([UC-55 Gerenciar financiamento])
        UC56([UC-56 Registrar parcela ou amortização extra])
    end

    U --- UC50
    U --- UC51
    U --- UC52
    U --- UC53
    U --- UC55
    UC53 -. include .-> UC54
    UC55 -. include .-> UC56
```

## UC-REL — Relatórios e configurações

```mermaid
flowchart LR
    U[Usuário]

    subgraph SYS[Controle Financeiro]
        UC60([UC-60 Ver painel do mês])
        UC61([UC-61 Gerar relatórios])
        UC62([UC-62 Exportar CSV])
        UC63([UC-63 Consultar auditoria])
        UC64([UC-64 Gerenciar notificações])
        UC17([UC-17 Aplicar privacidade da mesada])
    end

    U --- UC60
    U --- UC61
    U --- UC62
    U --- UC63
    U --- UC64
    UC60 -. include .-> UC17
    UC61 -. include .-> UC17
    UC62 -. include .-> UC17
    UC63 -. include .-> UC17
```

## Catálogo

| ID | Caso de uso | Fase | Diagrama de sequência |
|---|---|---|---|
| UC-01 | Entrar | 0 | [auth-login](sequencia/auth-login.md) |
| UC-02 | Renovar sessão | 0 | [auth-refresh](sequencia/auth-refresh.md) |
| UC-03 | Sair | 0 | [auth-logout](sequencia/auth-logout.md) |
| UC-04 | Solicitar redefinição de senha | 0 | [auth-password-reset](sequencia/auth-password-reset.md) |
| UC-05 | Redefinir senha | 0 | [auth-password-reset](sequencia/auth-password-reset.md) |
| UC-06 | Ver e encerrar sessões | 0 | — (CRUD) |
| UC-10 a UC-18 | Contas e transações | 1 | a fazer no início da fase 1 |
| UC-20 a UC-26 | Open Finance | 2 | a fazer no início da fase 2 |
| UC-30 a UC-38 | Planejamento | 3 | a fazer no início da fase 3 |
| UC-40 a UC-46 | Terceiros e benefícios | 4 | a fazer no início da fase 4 |
| UC-50 a UC-56 | Patrimônio | 5 | a fazer no início da fase 5 |
| UC-60 a UC-64 | Relatórios e configurações | 6 | a fazer no início da fase 6 |
