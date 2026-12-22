# Diagrama de casos de uso

> Vigente · 2026-11-16 · atualizado em 2026-12-01 · Fonte: [especificação](../../especificacao.md), seção 5.
> Revisado em 2026-11-30 (**virada para o manual**): a integração com o Pluggy saiu; tudo é lançado à mão. Ver [Virada para o manual](#virada-para-o-manual--especificação-2026-11-30).
> Notação (flowchart Mermaid): **retângulo** = ator · **elipse** = caso de uso · **caixa** = fronteira do sistema · linha tracejada = `«include»`/`«extend»`.

## Atores

| Ator | Descrição |
|---|---|
| **Usuário** | Davi ou a noiva. Os dois têm as mesmas permissões; o que muda é a visibilidade da mesada do outro. |
| **Agendador** | Vercel Cron, que dispara o job diário (`daily-planning`). |
| **Resend** | Serviço de e-mail (sistema externo). |

## Visão geral por módulo

```mermaid
flowchart LR
    U[Usuário]
    A[Agendador]
    R[Resend]

    subgraph SYS[Controle Financeiro]
        M1([Autenticação])
        M2([Contas, transações e cartões])
        M4([Planejamento])
        M5([Terceiros e benefícios])
        M6([Patrimônio])
        M7([Relatórios e configurações])
    end

    U --- M1
    U --- M2
    U --- M4
    U --- M5
    U --- M6
    U --- M7
    A --- M4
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
    end

    U --- UC01
    U --- UC02
    U --- UC03
    U --- UC04
    U --- UC05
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
        UC18([UC-18 Gerenciar cartões, faturas e parcelamentos])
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

## UC-OF — Open Finance e revisão (abandonado)

Os casos UC-20 a UC-26 (conectar, sincronizar, regras, revisar, gerenciar regras, casamentos e log) saíram em 2026-11-30, com a integração. O UC-18 (cartões) foi refeito para o lançamento manual e passou para o módulo de contas e transações.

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
        UC65([UC-65 Escolher a aparência])
        UC17([UC-17 Aplicar privacidade da mesada])
    end

    U --- UC60
    U --- UC61
    U --- UC62
    U --- UC63
    U --- UC64
    U --- UC65
    UC60 -. include .-> UC17
    UC61 -. include .-> UC17
    UC62 -. include .-> UC17
    UC63 -. include .-> UC17
```

## Fase 1 — especificação dos casos de uso

> Escrita no início da fase 1 (2026-11-22). Tabelas, funções SQL e restrições em [04, seção 14](../04-banco-de-dados.md#14-fase-1-contas-categorias-e-transações). Os CRUDs seguem o [fluxo padrão de requisição](sequencia/requisicao-padrao.md).

### Regras gerais da fase 1

| # | Regra |
|---|---|
| G1 | **Quem pode alterar**: numa conta **com dono**, só o dono lança, edita ou exclui transações. Numa conta **do casal** (sem dono), os dois. **Exceção: transferências**, que qualquer um dos dois registra, edita ou exclui (não têm itens nem parte privada, e um Pix entre os dois sempre toca a conta do outro). Ver é sempre permitido aos dois, com a privacidade da mesada (UC-17). |
| G2 | **Tipos de transação nesta fase**: `expense`, `income`, `transfer` e `adjustment`. `refund` chega na fase 4. O pagamento de fatura é uma transferência comum (`transfer`) da conta corrente para o cartão, pelo fluxo de transferência (UC-14). O aporte e o resgate (`investment_*`) são lançados só em Patrimônio › Investimentos (UC-50), e a amortização extra, só em Patrimônio › Financiamento (UC-56). `card_bill_payment` é um valor legado do enum, nunca usado (revisto em 2026-11-30 e 2026-12-01). |
| G3 | **Sinal do valor**: despesa sempre negativa, receita sempre positiva, transferência negativa na origem e positiva no destino, ajuste com qualquer sinal (nunca zero). O usuário digita o valor sem sinal; o tipo define o sinal (no ajuste, a tela pergunta se aumenta ou diminui o saldo). |
| G4 | **Excluir** uma transação é arquivá-la (`archived_at`): some de listas, saldos e painel, mas fica no banco e no log de auditoria. Não há `DELETE`. |
| G5 | **Concorrência**: toda edição envia o `updatedAt` lido; se o outro usuário alterou antes, a API responde 409 e a tela pede para recarregar. |
| G6 | **Contas arquivadas** não aparecem nos formulários e não recebem lançamentos novos, mas continuam nas listas, nos saldos e no histórico. |
| G7 | **Datas**: `transaction_date` é a data do movimento na conta; `reference_month` (competência) vem preenchida com o mês da data e pode ser trocada. Não se lança antes da data do saldo inicial da conta. |

### UC-10 Gerenciar instituições e contas

- **Instituições**: lista com as seis da carga inicial (Nubank, Itaú, Santander, Mercado Pago, Caju, Caixa) e cadastro de novas (nome). Renomear e arquivar.
- **Contas**: dono (Davi, Josy ou "casal"), instituição, tipo (`checking`, `credit_card`, `investment`, `benefit`, `financing`), apelido, saldo inicial e a data desse saldo.
  - Apelido único por dono entre as contas ativas ("Conta Itaú" pode existir para os dois).
  - **Dono e tipo não mudam depois do primeiro lançamento** (mudariam a privacidade e o sentido do saldo de lançamentos antigos). Para trocar, arquiva-se a conta e cria-se outra.
  - Saldo inicial e data podem ser corrigidos enquanto nenhum lançamento for anterior à nova data.
  - **Saldo atual** = saldo inicial + soma das transações ativas da conta. Cartão de crédito com saldo negativo = valor devido.
  - Todas as contas são manuais (a ligação com o Open Finance saiu em 2026-11-30). O cartão de crédito tem também o dia de fechamento e o dia de vencimento (UC-18).
- **Telas**: lista de contas agrupada por dono e, dentro dele, por tipo (com o subtotal das ativas de cada tipo; ativas primeiro, com saldo atual), formulário de cadastro e edição, ação de arquivar.

### UC-11 Gerenciar categorias e subcategorias

- **Carga inicial por migration**: as duas árvores da [especificação, 5.2](../../especificacao.md#52-categorias-e-subcategorias), com `Mesada › Mesada básica` e `Mesada › Mesada extra` privadas. Na migration, "Salário Noiva" vira "Salário Josy".
- Criar, renomear, reordenar e arquivar categorias e subcategorias. Arquivar uma categoria esconde as subcategorias dela sem mexer nelas: subcategoria ativa é a não arquivada **numa categoria ativa**, e tudo volta ao reativar a categoria.
- **O tipo da categoria (despesa/receita) e a categoria de uma subcategoria não mudam.** Para "mover" uma subcategoria, cria-se outra no lugar certo e usa-se a **reclassificação**: os itens da antiga passam para a nova (operação atômica, auditada). A antiga pode então ser arquivada.
  - A reclassificação entra no PR 4, junto com os itens das transações. Só vale entre subcategorias do mesmo tipo e com a mesma marcação de privada. Numa subcategoria privada, ela move só os itens das contas de quem pede (nunca os do outro).
- Marcações da subcategoria: `is_private` (mesada) e `is_essential` (modo Emergência, usado na fase 3). Mudar `is_private` vale também para os lançamentos antigos; a tela avisa antes de salvar. Cada um só muda a marcação de uma subcategoria sem lançamentos da outra pessoa (G39).
- **Tela**: em Configurações, as duas árvores (abas no celular).

### UC-12 / UC-13 Lançar transação manual com itens

- **Campos**: conta (ativa), tipo (despesa, receita ou ajuste; transferência é o UC-14), data, competência, valor, descrição e, para despesa/receita, os **itens**.
- **Itens** (obrigatórios em despesa e receita, proibidos em ajuste):
  - cada um com subcategoria **ativa** do mesmo tipo da transação (despesa → árvore de despesas), valor maior que zero e notas opcionais;
  - a soma dos itens é igual ao valor da transação. A tela preenche o primeiro item com o valor total e recalcula o restante ao dividir;
  - itens em subcategoria **privada** só em conta com dono: a mesada é sempre de alguém.
- **Arquivar (excluir)** é uma atualização simples de `archived_at` com o `updatedAt` lido; não precisa de função SQL.
- **Edição**: troca os itens inteiros numa operação atômica (o log de auditoria guarda o antes e o depois). Itens que já usavam uma subcategoria hoje arquivada podem continuar com ela.
- A coluna `original_description` (descrição do momento do lançamento) saiu em 2026-12-01 ([04, seção 21.6](../04-banco-de-dados.md#216-limpeza-do-pente-fino-2026-12-01)): no manual, era sempre igual à descrição.
- **Erros de negócio**: soma dos itens diferente do valor; subcategoria de outro tipo ou arquivada; item privado em conta do casal; conta arquivada; data anterior ao saldo inicial; sem permissão (G1).

### UC-14 Registrar transferência entre contas

- **Campos**: conta de origem, conta de destino (diferentes e ativas), data, competência, valor e descrição.
- Grava **duas transações** do tipo `transfer` ligadas pelo mesmo `transfer_id`: saída na origem e entrada no destino, mesma data e competência, numa operação atômica.
- Editar ou excluir uma ponta age sempre sobre **as duas**.
- Não entra em receita nem despesa. Transferir para um cartão é o **pagamento da fatura** (UC-18), lançado por este fluxo. A caixinha e a conta do financiamento não aceitam a transferência comum: o **aporte** e o **resgate** são lançados em Patrimônio › Investimentos (UC-50), e a **amortização extra**, em Patrimônio › Financiamento (UC-56).

### UC-15 Anexar comprovante

- Na tela da transação: enviar, listar, baixar e excluir anexos (PDF, JPG, PNG ou HEIC).
- **Limite de 4 MB por arquivo**: é o máximo que uma função da Vercel aceita no corpo da requisição (4,5 MB). A tela reduz fotos antes do envio para caber.
- O back-end confere o tipo pelo **conteúdo** do arquivo (não pelo nome nem pelo cabeçalho), grava no bucket privado com caminho gerado e só então registra o anexo. Se o registro falhar, apaga o arquivo enviado.
- Download por **URL assinada de 5 minutos**, gerada só para quem pode ver a transação inteira.
- Quem pode anexar ou excluir: as mesmas pessoas que podem editar a transação (G1). Excluir arquiva o registro; o arquivo fica no bucket.
- **Privacidade**: anexos de uma transação com qualquer item privado ficam invisíveis para o outro usuário (o comprovante mostraria a compra inteira).

### UC-16 / UC-17 Consultar transações com privacidade da mesada

- **Lista** paginada, mais recente primeiro, com filtros:
  - **período**: competência (padrão: mês atual) ou intervalo pela data do lançamento;
  - conta, tipo e categoria (a categoria inteira ou uma subcategoria), sempre à vista;
  - em **"Mais filtros"**: período, dono da conta (um de vocês ou o casal), texto na descrição, faixa de valor (o valor do lançamento, sem sinal, com os dois limites incluídos) e pessoa com parte num item.
- Os filtros ficam no **endereço da página**: recarregar ou abrir o link mostra a mesma lista. Os filtros ativos aparecem como etiquetas que dá para remover, e "Limpar filtros" volta ao padrão no mesmo mês.
- Acima da lista: quantos lançamentos o filtro encontrou e a **soma** deles (com sinal), de todas as páginas.
- O CSV (UC-62) usa os mesmos filtros.
- **Detalhe**: dados, itens, anexos e a outra ponta (transferência).
- **Privacidade (P2)**, aplicada quando quem vê não é o dono da conta:
  - itens em subcategoria privada são removidos;
  - se **todos** os itens forem privados, a transação não aparece (nem na lista, nem no detalhe, nem na busca: o detalhe responde 404);
  - numa transação mista, o valor exibido é a soma dos itens visíveis, sem indicar que existe outra parte;
  - filtrar por uma subcategoria ou categoria privada não traz nada do outro;
  - anexos: ver UC-15.
- **Saldos de conta** continuam com o valor real (incluem a mesada).
- A regra roda em **dois lugares, testados juntos**: o filtro de linhas fica na função SQL da lista (para a paginação e o total ficarem certos) e a remoção dos itens fica no `AllowancePrivacyPolicy`. Um teste de integração cobre os dois com os mesmos casos.

### UC-60 Ver painel do mês (versão simples)

- Mês escolhido (padrão: o atual), por **competência**:
  - **receitas**, **despesas** e **saldo do mês**, só com `expense` e `income` (transferências e ajustes ficam fora);
  - despesas **por categoria**, com as subcategorias ao abrir;
  - **mesada** do outro usuário como uma linha só na lista de despesas ("Mesada — Josy: R$ 420"); a própria mesada aparece na categoria Mesada, com o detalhe. As linhas sempre somam o total de despesas. Uma receita marcada como privada segue a mesma regra ("Privado — {nome}");
  - **saldo atual de cada conta** ativa, agrupado por dono (o casal por último) e, dentro dele, por tipo (com o subtotal de cada tipo, na ordem do campo "Tipo").
- Sem orçamento, compromissos, reservas e valores a receber, que chegam nas fases 3 a 5.

## Catálogo

| ID | Caso de uso | Fase | Diagrama de sequência |
|---|---|---|---|
| UC-01 | Entrar | 0 | [auth-login](sequencia/auth-login.md) |
| UC-02 | Renovar sessão | 0 | [auth-refresh](sequencia/auth-refresh.md) |
| UC-03 | Sair | 0 | [auth-logout](sequencia/auth-logout.md) |
| UC-04 | Solicitar redefinição de senha | 0 | [auth-password-reset](sequencia/auth-password-reset.md) |
| UC-05 | Redefinir senha | 0 | [auth-password-reset](sequencia/auth-password-reset.md) |
| UC-06 | ~~Ver e encerrar sessões~~ | — | Removido em 2026-12-01 (nunca construído) |
| UC-10 | Gerenciar instituições e contas | 1 | — (CRUD; regras abaixo) |
| UC-11 | Gerenciar categorias e subcategorias | 1 | — (CRUD; regras abaixo) |
| UC-12, UC-13 | Lançar transação manual com itens | 1 | [tx-lancar-com-itens](sequencia/tx-lancar-com-itens.md) |
| UC-14 | Registrar transferência entre contas | 1 | [tx-transferencia](sequencia/tx-transferencia.md) |
| UC-15 | Anexar comprovante | 1 | [tx-anexo](sequencia/tx-anexo.md) |
| UC-16, UC-17 | Consultar transações (com privacidade da mesada) | 1 | [tx-listar-com-privacidade](sequencia/tx-listar-com-privacidade.md) |
| UC-18 | Gerenciar cartões, faturas e parcelamentos | virada | — (regras na virada para o manual, abaixo) |
| UC-60 | Ver painel do mês (versão simples) | 1 | [painel-do-mes](sequencia/painel-do-mes.md) |
| UC-20 a UC-26 | Open Finance, regras, revisão, casamentos e log | 2 (abandonada) | — (removidos em 2026-11-30) |
| UC-30, UC-31 | Compromissos e ocorrências do mês | 3 | [plan-job-diario](sequencia/plan-job-diario.md) (regras na fase 3, abaixo) |
| UC-32 | Vincular pagamento a ocorrência | 3 | — (pergunta no formulário; regras abaixo) |
| UC-33 a UC-35 | Orçamento, modo Emergência e previsto x realizado | 3 | — (regras abaixo) |
| UC-36 | Gerenciar mesadas | 3 | — (regras abaixo) |
| UC-37 | Destinar sobra da mesada a reserva | 5 | — (regras abaixo, com as reservas) |
| UC-38 | Enviar lembretes e avisos | 3 | [plan-job-diario](sequencia/plan-job-diario.md) |
| UC-40 | Gerenciar pessoas | 4 | — (CRUD; regras na fase 4, abaixo) |
| UC-41 | Ratear item com pessoas | 4 | — (regras abaixo) |
| UC-42, UC-46 | Registrar reembolso, estorno ou cashback | 4 | — (regras abaixo) |
| UC-43, UC-44 | Baixa e valores a receber | 4 | — (regras abaixo) |
| UC-45 | Registrar benefício Caju | 4 | — (regras abaixo) |
| UC-50 a UC-52 | Investimentos: aportes e resgates, saldos e rendimento | 5 | — (regras abaixo) |
| UC-53, UC-54 | Reservas e vínculos com contas | 5 | — (regras abaixo) |
| UC-55, UC-56 | Financiamento: contrato, parcelas e amortizações extras | 5 | — (regras abaixo) |
| UC-61 | Gerar relatórios (despesas por categoria, evolução, receitas por fonte) | 6 | — (regras abaixo) |
| UC-62 | Exportar CSV dos lançamentos | 6 | — (regras abaixo) |
| UC-63 | Consultar auditoria (histórico no registro) | 6 | — (regras abaixo) |
| UC-64 | Gerenciar notificações (novo aviso de retrato) | 6 | — (regras abaixo) |
| UC-60 (completo) | Painel do mês com as faturas de cartão | 6 | — (regras abaixo) |
| UC-65 | Escolher a aparência (tema do DaisyUI) | 6 | — (regras abaixo) |

## Fase 2 — Open Finance (abandonada)

> Escrita no início da fase 2 (2026-11-23), entregue e **abandonada em 2026-11-30**: a integração com o Meu Pluggy saiu e tudo passou a ser lançado à mão ([especificação, seção 6](../../especificacao.md#6-integração-open-finance-abandonada-em-2026-11-30)). O texto original fica no git.

O que saiu, com o substituto quando há:

| Saiu | Substituto |
|---|---|
| UC-20 Conectar conta via Open Finance (credenciais, conexões, vínculo de contas) | Nenhum: as contas são manuais |
| UC-21 Sincronizar transações (cron, upsert, pendentes e cancelados, log) | Nenhum: lançamento manual e lançamento rápido |
| UC-22 e UC-24 Regras automáticas e o motor de regras | **Nenhum.** O lançamento rápido já ordena as subcategorias mais usadas |
| UC-23 Caixa "A revisar" (revisar uma, em lote, "A classificar") | Nenhum: o lançamento já nasce classificado |
| UC-25 Casamentos (transferência, pagamento de fatura, lançamento repetido) | Transferência e pagamento de fatura lançados de uma vez pelo fluxo de transferência (UC-14) |
| UC-26 Log de sincronização | Nenhum |
| G8 a G14 (credenciais, só contas vinculadas, janela pelo saldo inicial, idempotência por `external_id`, dado do banco imutável e `canceled`, caixa de entrada só do dono, sinal do cartão invertido) | Não se aplicam mais |
| UC-18 com faturas vindas do banco | UC-18 refeito: fatura calculada e compra parcelada manual (abaixo) |

## Virada para o manual — especificação (2026-11-30)

> Decisões do Davi nesta data: arquivar os poucos lançamentos importados e recomeçar à mão; remover as regras automáticas **sem substituto**; cartões com **dia de fechamento e de vencimento**, fatura **calculada pelo app** e **compra parcelada** no lançamento; tirar a caixa "A revisar" (a sugestão de conta da casa vai para o formulário); investimentos só com retrato e movimentos manuais. Tabelas e funções em [04, seção 20](../04-banco-de-dados.md#20-virada-para-o-manual).

### Regras revistas

| # | Antes | Agora |
|---|---|---|
| G2 | Pagamento de fatura e aporte chegavam nas fases 2 e 5, importados | Pagamento de fatura: transferência comum para o cartão (UC-14). Aporte e resgate: só em Patrimônio › Investimentos (UC-50). Amortização extra: só em Patrimônio › Financiamento (UC-56) |
| G20 | Havia o aviso de revisão pendente | Sem aviso de revisão; o de fatura usa a fatura calculada |
| G28 | Retrato do Open Finance ou manual | Retrato sempre manual |
| G35 | Faturas em aberto vindas do banco | Faturas em aberto calculadas (UC-18) |

Ficam como estavam: G1, G3 a G7, G15 a G19, G21 a G27, G29 a G34.

### UC-18 Gerenciar cartões, faturas e parcelamentos

- **Cartão**: a conta `credit_card` tem **dia de fechamento** e **dia de vencimento** (1–31; num mês mais curto, vale o último dia). Os dois vão juntos e só existem no cartão. Sem eles, o cartão funciona, mas a tela do cartão pede os dias para montar as faturas.
- **Fatura de uma compra** (`bill_month`, o mês do vencimento): a fatura fecha no começo do dia do fechamento: a compra entra na fatura que fecha depois dela, e a feita no próprio dia do fechamento já cai na seguinte (como nos bancos); a fatura vence no dia de vencimento seguinte ao fechamento (no mesmo mês, se o dia de vencimento é maior que o de fechamento; senão, no mês seguinte). O formulário (campo **Fatura**) e o lançamento rápido preenchem assim; a pessoa pode trocar. Sem fatura no corpo, o servidor calcula pela data.
- **Competência das compras** (`reference_month`) sai da fatura e da escolha do **dono do cartão** em Configurações › Cartões (`users.card_competence`): **mês do vencimento** (padrão) ou **mês anterior ao vencimento**. O cartão do casal usa sempre o mês do vencimento. O banco deriva a competência (trigger) e ignora a que vier no corpo; trocar a escolha recalcula os lançamentos dos cartões da pessoa numa transação só (`set_card_competence`).
- **Fatura calculada** (não há cadastro de fatura), pela fatura de cada lançamento (`bill_month`):
  - **total** = compras − estornos do cartão naquela fatura;
  - **pagamentos** = transferências que entram no cartão. Eles formam um caixa único que quita as faturas **mais antigas primeiro**, como o banco faz;
  - status **aberta** (ainda não fechou), **paga em parte**, **em aberto** (fechou sem pagamento) ou **paga**.
- **Compra parcelada** ("Parcelas", de 2 a 48, numa despesa de cartão, no formulário):
  - cria as N parcelas de uma vez, com `installment_number` (1..N), `installment_count` (N) e a `purchase_date`;
  - o valor de cada parcela é o total ÷ N, e os centavos que sobram ficam na **primeira**;
  - a data de cada parcela é a da compra mais 0..N−1 meses, e a fatura, a informada mais 0..N−1 meses (a competência de cada uma sai da sua fatura);
  - os itens e o rateio (UC-41) valem para todas, na proporção do valor de cada parcela;
  - editar os itens de uma parcela muda as outras da mesma compra (na proporção); excluir uma parcela exclui só ela.
- **Tela do cartão** (Contas › cartão): o que falta pagar nas faturas fechadas, o **comprometido** (parcelas em faturas futuras), as compras parceladas (total, quantas faltam) e as faturas por mês (fechamento, vencimento, total, pago, status).
- **Privacidade**: faturas e totais aparecem para os dois; a lista de compras parceladas segue P2 (as descrições podem ser da mesada).
- **Pagamento da fatura**: transferência da conta corrente para o cartão (UC-14). Não conta como despesa: as despesas são as compras.
- **Aviso** `card_bill_due_soon` (UC-38): fatura fechada, com valor a pagar, que vence em até 3 dias. Título com a data fixa ("Fatura do Nubank vence em 08/12"), corpo com o período das compras e o valor em aberto ("Compras de 01/11 a 30/11 · em aberto: R$ X") e link para o cartão com essa fatura em destaque (`?fatura=AAAA-MM`).
- Guia de uso: [cartões](../../guias/cartoes.md).

### O que mais saiu

- **Motor de regras** (condições, ações, prioridade, "aplicar regras", ação "ligar ao compromisso"): removido, sem substituto.
- **Caixa "A revisar"**: removida, com a revisão em lote, os badges de pendente, o banner no Início e a linha "A classificar" no painel e no orçamento.
- **Sugestões automáticas** que dependiam dos dados do banco: casamentos, sugestões de reembolso pelo documento do Pix e pelo estorno importado, caixinhas novas para vincular. A pergunta de conta da casa passou para o formulário (UC-32); a lista de compras candidatas segue na tela de reembolso (UC-42).

## Fase 3 — especificação dos casos de uso

> Escrita no início da fase 3 (2026-11-26). Tabelas e funções em [04, seção 17](../04-banco-de-dados.md#17-fase-3-planejamento). Decisões do Davi nesta data: orçamento **só por categoria**; na mesada, **o estouro zera no mês** (não desconta do acumulado); **os dois** alteram o valor das mesadas; o vínculo de um pagamento com a conta da casa é **sugerido** (a pessoa aceita). Na virada para o manual (2026-11-30), a sugestão passou para o formulário do lançamento e as regras saíram.

### Regras gerais da fase 3

| # | Regra |
|---|---|
| G15 | **Planejamento é do casal.** Compromissos, orçamento, modo do mês e valores das mesadas são vistos e alterados pelos dois, com auditoria. A privacidade da mesada (P2) continua valendo em tudo que mostra gasto |
| G16 | **Vigência por mês.** Valor de compromisso, linha do orçamento e mesada têm versões "a partir de" um mês (`valid_from`, primeiro dia do mês). O mês usa a última versão com `valid_from` ≤ mês. Mudar o valor cria uma versão nova; os meses anteriores não mudam (P3) |
| G17 | **Competência.** Orçamento, previsto x realizado e mesada usam o mês de competência (`reference_month`) dos itens, como o painel |
| G18 | **Ocorrências são geradas, não digitadas.** Cada compromisso ativo tem uma ocorrência por mês, criada pelo job diário (mês atual e seguinte) e, por garantia, ao abrir um mês. A geração é idempotente: `(commitment_id, reference_month)` é único |
| G19 | **Atrasada é calculada.** O status gravado é `expected`, `settled` ou `skipped`; "atrasada" é `expected` com vencimento antes de hoje (São Paulo). Não há job que mude status por data |
| G20 | **Avisos sem conteúdo privado.** Lembretes e e-mails nunca citam lançamentos, descrições ou subcategorias privadas. O aviso de fatura vai só para o dono do cartão e diz só o valor e o vencimento |

### UC-30 Gerenciar compromissos recorrentes

- **Campos**: nome; tipo (despesa ou receita); subcategoria do mesmo tipo e **não privada** (compromisso é do casal); periodicidade (só mensal nesta fase; o campo existe para anual etc.); dia de vencimento (1–31; num mês mais curto, vale o último dia); tipo de valor; responsável habitual (um dos dois ou o casal); conta habitual (opcional); meio de pagamento (boleto, Pix, cartão, débito automático, outro); essencial (vem da subcategoria, pode trocar); antecedência do lembrete em dias (padrão 3); mês de início.
- **Tipos de valor**:
  - `fixed`: o valor da versão vigente (G16);
  - `estimated`: a média dos valores pagos nas **3 últimas ocorrências pagas**; sem histórico, o valor da versão vigente;
  - `monthly_input`: sem valor até alguém informar no mês (ex.: parcela do apartamento). Enquanto falta, a ocorrência mostra "a informar" e entra nos avisos (UC-38).
- **Arquivar**: o compromisso deixa de gerar ocorrências; as ocorrências futuras ainda previstas viram `skipped`. As passadas ficam como estão. **Desarquivar** devolve a `expected` só as que o arquivamento pulou (sem pagamento e sem alteração depois), do mês atual em diante; as puladas à mão continuam puladas.
- **Tela** (Planejamento › Contas da casa): o mês em lista por vencimento, com status (prevista, paga, atrasada, pulada), valor previsto x pago, quem pagou e de qual conta, e o comprovante da transação ligada. Abas despesas/receitas; total previsto, pago e a pagar do mês.

### UC-31 Gerar ocorrências do mês

- Feita pelo job diário (UC-38) para o mês atual e o seguinte, e ao abrir um mês na tela (G18).
- Vencimento = dia de vencimento no mês (limitado ao último dia). Valor previsto conforme o tipo de valor, calculado **na geração**; trocar o valor do compromisso atualiza as ocorrências ainda previstas a partir do mês da nova versão (na edição, o mês só aparece depois de informar o valor novo). Trocar o dia de vencimento também só muda as ocorrências ainda previstas: as pagas e as puladas ficam com a data que tinham, e a tela de edição avisa isso.
- O valor previsto de **uma** ocorrência pode ser editado (é assim que se informa o `monthly_input`), sem mexer no compromisso.

### UC-32 Vincular pagamento a ocorrência

- **Ligar**: uma ocorrência prevista recebe **uma** transação (e uma transação paga no máximo uma ocorrência). A transação precisa estar ativa (não arquivada), na direção certa (saída para despesa, entrada para receita) e não pode ser só de mesada. Ligada, a ocorrência fica `settled`; o valor pago é o valor da transação. Quem pagou = dono da conta da transação (ou "casal").
- **Pergunta no formulário** (revisto em 2026-11-30): depois de salvar uma despesa (ou receita), se um item cai na subcategoria de um compromisso com ocorrência ainda prevista no mês de competência, o formulário pergunta **"Isto paga [conta] de [mês]?"**. **Sim** liga; **Não** guarda a recusa para aquele par (`occurrence_dismissals`) e a pergunta não volta. Com mais de uma ocorrência possível, a pessoa escolhe qual. A pergunta usa `find_occurrence_suggestions`: transação na direção certa, até 10 dias antes ou depois do vencimento (em **cartão de crédito**, a da mesma competência, isto é, o mês da fatura, não importa a data), com item na subcategoria do compromisso. O lançamento rápido não pergunta.
- **Na própria ocorrência**: a tela lista as transações candidatas (direção certa, ativas, ainda sem ocorrência, data até 15 dias antes ou depois do vencimento ou, em **cartão de crédito**, a mesma competência da ocorrência; sem filtro de subcategoria; as mais próximas do vencimento primeiro, até 30) para ligar à mão.
- **Pular** (`skipped`, com observação): o mês não teve a conta (ex.: isenção). **Desfazer** volta para prevista.
- Se a transação ligada for arquivada, a ocorrência volta a prevista.
- Os dois podem ligar, pular e desfazer (G15). Ligar não altera a transação.

### UC-33 Definir orçamento

- **Só por categoria** (de despesa). Cada linha tem o **valor** e o **valor em emergência** (o formulário preenche igual ao valor; 0 tira a categoria do previsto no modo Emergência) e vale a partir de um mês (G16). Uma versão pode encerrar a linha ("sem orçamento a partir de").
- **Ajuste só deste mês**: sobrescreve os dois valores num mês, sem criar versão.
- **Mesada não tem linha manual**: o orçado da categoria da mesada é a soma das mesadas vigentes dos dois no mês (UC-36), já conforme o modo.
- Categoria sem linha aparece no realizado, como "sem orçamento".

### UC-34 Alternar modo Normal/Emergência

- Cada mês tem um modo (`normal` por padrão). Qualquer um dos dois troca, a qualquer momento; a troca fica no log de auditoria.
- No modo Emergência: cada linha usa o valor em emergência; a **mesada extra** sai (vale só a básica); compromissos **não essenciais** saem do previsto e aparecem como "a cortar".

### UC-35 Acompanhar previsto x realizado

- **Tela Orçamento** (Planejamento › Orçamento), por mês e por categoria de despesa:
  - **orçado**: a linha vigente (ou o ajuste do mês), conforme o modo;
  - **realizado**: soma dos itens de despesa da categoria com competência no mês (nesta fase, sem descontar reembolsos: isso chega na fase 4). O detalhe mostra as subcategorias; na mesada, só o total por pessoa (P2);
  - **a pagar**: ocorrências de despesa da categoria ainda previstas no mês (as `monthly_input` sem valor aparecem como "a informar", sem somar);
  - **saldo** = orçado − realizado − a pagar.
- Linha à parte: o total do mês.
- **Receitas**: previstas (ocorrências de receita) x recebidas, por categoria, sem orçamento.
- **Painel do mês** ganha o resumo do orçamento (orçado, realizado, a pagar), as contas a vencer nos próximos 7 dias e as atrasadas.

### UC-36 Gerenciar mesadas

- Cada um tem **mesada básica** e **mesada extra**, com valor e vigência (G16). **Os dois** definem e alteram os valores de qualquer um (decisão de 2026-11-26), com auditoria.
- **Gasto da mesada** de uma pessoa = itens em subcategorias privadas, em contas dela, com competência no mês. Os dois tipos somam juntos: a mesada do mês é básica + extra (só a básica no modo Emergência).
- **Sobra do mês** = mesada − gasto, **ou zero se estourou** (decisão de 2026-11-26: o estouro aparece no mês, mas não desconta do acumulado). **Acumulado** = soma das sobras desde o primeiro mês com mesada (na fase 5, menos o que foi destinado a reservas: UC-37).
- **Tela Mesada** (Planejamento › Mesada):
  - a própria pessoa vê o mês (mesada, gasto por subcategoria, quanto falta), o histórico de meses com sobra e acumulado, e o atalho para os lançamentos dela na mesada;
  - do outro, só o total do mês contra o valor ("Mesada da Josy — nov/2026: R$ 420 de R$ 500"), o histórico de totais e o acumulado (P2).

### UC-38 Enviar lembretes e avisos

- **Job diário** (`/api/jobs/daily-planning`, cron da Vercel às 7h de São Paulo): gera as ocorrências (UC-31) e os avisos do dia; manda um **e-mail-resumo** por pessoa com os avisos novos que ela quer por e-mail.
- **Avisos**:

| Tipo | Quando | Para quem | E-mail (padrão) |
|---|---|---|---|
| `commitment_due_soon` | despesa prevista a N dias do vencimento (antecedência do compromisso) | responsável habitual; se for o casal, os dois | sim |
| `commitment_overdue` | despesa prevista com vencimento passado | idem | sim |
| `commitment_input_needed` | `monthly_input` sem valor a N dias do vencimento | idem | sim |
| `card_bill_due_soon` | fatura calculada (UC-18) fechada, com saldo a pagar, a 3 dias do vencimento | dono do cartão | sim |

- Cada aviso é gerado **uma vez** por referência (ex.: ocorrência + tipo): o job pode rodar de novo sem repetir.
- **Central de avisos** no app (sino no topo): lista, não lidos, marcar como lido, link para a tela do assunto. Avisos de algo já resolvido (ocorrência paga, fatura quitada pelos pagamentos) saem da lista de não lidos sozinhos.
- **Preferências** (Configurações › Avisos): por tipo, receber ou não por e-mail. A central mostra sempre.

## Fase 4 — especificação dos casos de uso

> Escrita no início da fase 4 (2026-11-27). Tabelas e funções em [04, seção 18](../04-banco-de-dados.md#18-fase-4-terceiros-e-benefícios). Decisões do Davi nesta data: o **Caju entra manual**, com um lançamento rápido no celular; o **rateio de uma compra parcelada vale para todas as parcelas**; quando a pessoa devolve **mais** que o esperado, o app **pergunta na hora** se o excedente vira crédito dela ou receita.

### Regras gerais da fase 4

| # | Regra |
|---|---|
| G21 | **Pessoas são do casal.** Os dois veem e alteram pessoas, rateios, reembolsos e baixas, com auditoria. Quem altera a transação continua seguindo G1 (o rateio é parte dela) |
| G22 | **Parte do casal.** Num item com rateio, a parte do casal é o valor do item menos as partes das pessoas. Relatórios, orçamento, painel e mesada contam só a parte do casal; as partes das pessoas vão para "A receber" |
| G23 | **Rateio não toca a mesada.** Item em subcategoria privada não tem rateio (a pessoa veria a mesada) |
| G24 | **Arredondamento em centavos.** Na divisão igual, o centavo que sobra fica com o casal (R$ 100,00 ÷ 3 = 33,34 + 33,33 + 33,33) |
| G25 | **Reembolso nunca é receita.** Uma transação `refund` (entrada) é distribuída em vínculos: partes de pessoas, itens de despesa (estorno sem pessoa), crédito de uma pessoa ou receita. A soma dos vínculos não passa do valor; o que falta vincular aparece como "a distribuir" |
| G26 | **Despesa líquida no mês do gasto.** O estorno sem pessoa abate o item no mês de competência dele (não no mês do estorno). A baixa (G27) entra no mês escolhido ao dar baixa |
| G27 | **Baixa.** O que uma pessoa não vai devolver pode virar despesa do casal: valor, subcategoria (de despesa, não privada) e mês. A parte da pessoa fica quitada |

### UC-40 Gerenciar pessoas

- Nome (único entre as ativas), chave Pix (opcional, só para consulta) e observação. Arquivar esconde dos formulários; o histórico continua.
- Tela Pessoas (Configurações › Pessoas) e o atalho "Nova pessoa" no rateio.

### UC-41 Ratear item com pessoas

- Em qualquer item de despesa não privado (lançamento manual ou edição): **Dividir** abre as partes, cada uma com pessoa e valor esperado.
- Atalhos: **100% para uma pessoa**, **dividir igualmente** entre o casal e N pessoas (G24), por **percentual** ou por **valor**. A soma das partes não passa do item.
- **Compra parcelada** (decisão de 2026-11-27, revista em 2026-11-30): o rateio definido na compra "em N vezes" (UC-18) vale para todas as parcelas criadas junto com ela:
  - cada parcela recebe os mesmos itens e partes (a proporção de cada parte é a mesma, G24 em cada uma);
  - editar o rateio de uma parcela oferece aplicar às outras parcelas da mesma compra.
  - Dá para mudar uma parcela isolada depois.
- A lista de lançamentos e o detalhe mostram "R$ 300 de R$ 900 é do casal".

### UC-42 Registrar reembolso

- Um reembolso é uma transação `refund` de entrada (o Pix do pai, o estorno do marketplace), lançada à mão.
- **Vincular** (no formulário do reembolso ou no detalhe): distribuir o valor entre
  - partes de **uma pessoa** em aberto (a tela lista as dela, as mais antigas primeiro), com o valor de cada uma;
  - **itens de despesa** (estorno sem pessoa), com o valor. A tela lista as **compras candidatas**: itens de despesa fora da mesada, de qualquer conta, até 90 dias antes do reembolso; primeiro os da mesma conta e mesmo valor, depois os da mesma conta;
  - **excedente** (decisão de 2026-11-27, escolha na hora): **crédito da pessoa** (abate os próximos valores dela) ou **receita** (Outras receitas › Outros, ou outra subcategoria de receita).
- Um reembolso pode cobrir várias partes, e uma parte pode receber vários reembolsos parciais.
- **Sem sugestões automáticas** (revisto em 2026-11-30): as sugestões pelo Pix e pelo estorno importado saíram com a caixa "A revisar". O vínculo é sempre escolhido na tela.

### UC-43 Dar baixa em valor não reembolsado

- Numa parte em aberto: **Manter pendente** (nada muda) ou **Dar baixa** (G27): o que falta vira despesa do casal na subcategoria e no mês escolhidos (padrão: a subcategoria do item e o mês atual), com o motivo. Auditado.
- Desfazer a baixa volta a parte para em aberto.

### UC-44 Consultar valores a receber

- **A receber** (menu Planejamento ou Lançamentos): por pessoa, o total em aberto (esperado − recebido − baixado − crédito), as partes em aberto (data, descrição e item da transação, esperado, recebido), o crédito disponível e o histórico (reembolsos e baixas).
- **Aplicar crédito**: usa o crédito da pessoa para quitar partes em aberto.
- O Início mostra o **a receber do mês** (partes ainda em aberto dos lançamentos da competência; cada parcela no seu mês) e o **atrasado** (partes de competências anteriores ainda em aberto), com o link. O crédito das pessoas não abate uma parte específica e só entra no total. (Revisto em 2026-12-07.)

### UC-45 Registrar benefício Caju

- O Caju é uma conta do tipo `benefit` da Josy, **manual** (decisão de 2026-11-27).
- **Lançamento rápido** (celular): conta já escolhida (a última usada), valor, subcategoria (as mais usadas primeiro), data de hoje e descrição opcional. Salva e já deixa pronto o próximo.
- O crédito mensal entra como receita em **Benefícios › Caju** (pode ser uma conta da casa de receita, fase 3).
- **Renda × benefícios**: o painel separa "Renda" (receitas fora de Benefícios) de "Benefícios"; o orçamento e o painel mostram a composição por tipo de conta ("Alimentação: R$ 2.300 = Caju R$ 2.000 + bolso R$ 300"); o orçamento pode ser visto pelo **total** ou só pelo **bolso** (sem as contas de benefício).

### UC-46 Registrar estorno ou cashback

- **Estorno** é reembolso (UC-42): sem pessoa, abate o item da compra (G26).
- **Cashback** é receita (Outras receitas › Cashback), lançada à mão (o lançamento rápido serve).

## Fase 5 — especificação dos casos de uso

> Escrita no início da fase 5 (2026-11-29). Tabelas e funções em [04, seção 19](../04-banco-de-dados.md#19-fase-5-patrimônio). Decisões do Davi nesta data:
>
> - **Uma conta de investimento por caixinha.** O Davi tem duas no Nubank: a **Turbo**, com o dinheiro da fatura do mês (giro, não é reserva), e a **comum**, que é a reserva de emergência. Pode criar outras no futuro.
> - ~~A conexão da Josy no Pluggy fica por último.~~ Revisto em 2026-11-30: a Reserva Itaú entra como mais uma caixinha manual, quando ela quiser.
> - **O financiamento da Caixa já está ativo** (parcelas sendo pagas): entra nesta fase, lançado à mão.
> - **A sobra da mesada vai para uma reserva ligada a um aporte real.** O app liga o aporte à reserva e tira o valor do acumulado da mesada.
> - **Virada para o manual (2026-11-30)**: investimentos só com **retrato de saldo** e **movimentos** lançados à mão. As caixinhas não vêm mais do Open Finance.

### Regras gerais da fase 5

| # | Regra |
|---|---|
| G28 | **Saldo de investimento é o retrato.** O saldo de uma conta de investimento é o último **retrato de saldo**, registrado à mão a partir do app do banco, mais os movimentos lançados depois dele (aporte soma o bruto, resgate tira o bruto, ajuste soma com o sinal); sem retrato, o saldo inicial mais os movimentos. Nunca uma estimativa (P6) |
| G29 | **Rendimento do período** = saldo final − saldo inicial − aportes + resgates brutos (ajustes são correções, não rendimento). Bate com o banco porque só usa valores informados a partir dele |
| G30 | **Aporte e resgate não são receita nem despesa.** IR e IOF do resgate aparecem nos investimentos (pagos no período), não no orçamento |
| G31 | **Reserva = soma das partes das contas vinculadas**, cada uma integral, por valor ou por percentual, com **vigência**. Mudar um vínculo encerra o atual e abre outro; o histórico não muda |
| G32 | **Sobra da mesada destinada** (UC-37) é um aporte real ligado a uma reserva; o valor sai do acumulado da mesada de quem destinou |
| G33 | **Saldo devedor do financiamento** = saldo inicial (de quando o acompanhamento começa) − amortizações das parcelas pagas − amortizações extras |
| G34 | **A parcela do financiamento é despesa** (Moradia › Parcela do apartamento, como hoje). A **amortização extra** é transferência para a conta do financiamento, não despesa |
| G35 | **Patrimônio** = saldos das contas correntes, de benefício e de investimento − o que se deve nos cartões (o saldo do cartão: faturas fechadas e a atual, e as parcelas futuras, porque a compra já foi feita) − saldo devedor do financiamento (G33) |

### UC-50 Registrar aporte ou resgate

- **Só à mão** (revisto em 2026-11-30), na tela da caixinha (Patrimônio › Investimentos › caixinha › **Aporte ou resgate**): aporte, resgate (bruto, IR, IOF, copiados do app do banco; o líquido é calculado) ou ajuste, com data e valor.
- **Aporte e resgate são transferências com uma conta corrente** (G30): o app lança a saída da conta corrente e a entrada na caixinha (ou o contrário, no resgate, pelo **líquido**) e o movimento ligado a elas. IR e IOF ficam no movimento. As pontas aparecem em Lançamentos como "Aplicação" e "Resgate", só para leitura.
- A caixinha **não** aceita transferência comum nem despesa/receita: aporte e resgate passam sempre por esta tela (assim o saldo e o rendimento ficam certos).
- **Ajuste**: aumenta ou diminui o saldo sem passar pela conta corrente (raro; o normal é registrar um retrato, UC-51).
- **Corrigir = excluir e lançar de novo.** Excluir arquiva o movimento e as pontas (auditado).
- Em Lançamentos, abrir uma das pontas não mostra o formulário de transferência: a tela diz que é um aporte ou resgate e leva à caixinha, onde se corrige ou exclui. A amortização extra leva a Patrimônio › Financiamento (UC-56). (Revisto em 2026-12-05.)
- **Caixinha arquivada** (G6): não recebe aporte, resgate, ajuste nem retrato, e não se renomeia, mas **dá para excluir** os movimentos e os retratos dela (a tela avisa e esconde o resto). Em Investimentos, **Mostrar arquivadas** lista as caixinhas arquivadas com o link para cada uma. Para lançar de novo, reativa-se a conta em Contas. (Revisto em 2026-12-05.)

### UC-51 Registrar saldo de investimento

- **Retrato manual** (**Registrar saldo**): data e valor que o app do banco mostra, no fim do dia. Um por conta e dia; registrar de novo no mesmo dia substitui. Não pode ser de um dia futuro nem anterior ao saldo inicial da conta.
- Sugestão de uso: um retrato no fim de cada mês, para o rendimento do mês (UC-52) ficar certo.
- O saldo da conta de investimento em Contas, em Investimentos e no Início segue G28: o último retrato (com a data dele) mais os movimentos depois dele.

### UC-52 Consultar rendimento

- Tela **Investimentos** (menu **Patrimônio**): o total investido e cada caixinha (saldo e data do último retrato); o **mês a mês** dos últimos 12 meses somando as caixinhas (saldo no fim, aportes, resgates, IR + IOF e **rendimento**, G29).
- Tela da **caixinha**: o mesmo mês a mês só dela, os movimentos e os retratos.
- O rendimento de um mês só aparece quando há retrato **dentro** dele; sem retrato, "sem dados", e o que rendeu entra no próximo mês que tiver retrato. No total, soma só as caixinhas com retrato no mês.

### UC-53 Gerenciar reservas

- **Reserva** (Patrimônio › **Reservas**): nome, descrição, valor-alvo e data-alvo (opcionais), prioridade (0 = mais importante), arquivar. O Davi cria as duas iniciais: **Reserva de emergência** e **Amortização do financiamento**.
- Tela **Reservas**: cada reserva com saldo (G31), % do alvo e projeção; o total nas reservas. A tela da reserva traz também as caixinhas vinculadas e o saldo mês a mês (12 meses).
- **Evolução e projeção** começam no mês do primeiro vínculo (antes dele o saldo é zero, e vincular não é crescimento). **Projeção**: crescimento médio por mês entre o saldo de 6 meses atrás (ou o mais antigo que houver) e o do mês atual; "no ritmo dos últimos 6 meses, o alvo chega em N meses". Sem alvo, com o alvo atingido ou sem crescimento, sem projeção.
- O **Início** mostra as reservas ativas com saldo e % do alvo, e o **patrimônio** (G35).

### UC-54 Vincular contas a reserva

- Na reserva: **Vincular caixinha** (conta de investimento): a caixinha inteira, um percentual ou um valor fixo (no máximo o saldo da caixinha), a partir de uma data.
- Vale no dia d se começou até d e não terminou (o término é exclusivo). **Encerrar** grava a data em que deixa de valer; o histórico antes dela continua com o vínculo antigo. Encerrar no próprio dia em que começa (ou antes) remove o vínculo, para corrigir um lançado por engano.
- Trocar a parte = encerrar o atual e vincular de novo a partir da mesma data.
- No mesmo dia, uma caixinha não passa de 100% somando as reservas, e a vinculada inteira não se divide com outra; a mesma caixinha não se repete na mesma reserva em períodos que se sobrepõem.
- Plano: Reserva de emergência = caixinha comum do Davi (inteira); depois, + Reserva Itaú da Josy.

### UC-37 Destinar sobra da mesada a reserva

- Em Planejamento › Mesada, na **própria** mesada com acumulado positivo: **Destinar a uma reserva**. Escolhe **um aporte real** (UC-50) dos últimos 60 dias numa caixinha vinculada a uma reserva na data do aporte, a reserva e o valor: no máximo o acumulado e o que ainda resta do aporte (somando as destinações dos dois).
- O acumulado da mesada passa a ser: soma das sobras − destinações (G32). A destinação conta no mês em que foi feita (coluna "Destinado" no histórico).
- **Desfazer** devolve o valor ao acumulado. Excluir o aporte (UC-50) desfaz também as destinações dele.
- Cada um destina só a própria sobra e vê só as próprias destinações (P2); o outro vê o acumulado menor e o aporte na reserva.

### UC-55 Gerenciar financiamento

- **Contrato** (Patrimônio › **Financiamento**, numa conta do tipo `financing`, do casal): valor financiado, data, sistema (SAC), taxa anual, prazo total em meses e, porque o acompanhamento começa no meio do contrato, o **saldo devedor antes da primeira parcela acompanhada**, o número e o vencimento dela.
- Tela **Financiamento**: saldo devedor atual (G33), total amortizado no app, juros e seguros/taxas pagos, parcelas que faltam, fim previsto, juros previstos e a **projeção SAC** das próximas 12 parcelas. A projeção é calculada a cada abertura, não gravada:
  - parte do saldo depois de todas as parcelas lançadas e das amortizações extras;
  - amortização constante = a maior entre a da última parcela lançada e saldo ÷ parcelas restantes (a extra que reduz o prazo encurta a projeção); se a amortização extra mais recente reduz a parcela, ou se ainda não há parcela, saldo ÷ parcelas restantes pelo prazo;
  - juros sobre o saldo pela taxa mensal equivalente ((1 + anual)^(1/12) − 1); seguros e taxas repetem a última parcela.
- O saldo da conta do financiamento em Contas é o saldo devedor, negativo, e entra no patrimônio (G35).
- A conta do financiamento não recebe lançamento nem transferência comum: tudo passa pela tela do financiamento.

### UC-56 Registrar parcela ou amortização extra

- **Parcela** (do boleto da Caixa): número (da primeira acompanhada até o prazo), vencimento e a decomposição (amortização, juros, seguros, taxas); o total é a soma das partes.
  - **Lançar parcela** já vem com a próxima da projeção SAC, para só conferir com o boleto.
  - **Paga em**: a data do pagamento (vazio = em aberto). Só a parcela paga reduz o saldo devedor.
  - **Ligar ao pagamento**: "Buscar a despesa" sugere as despesas ativas de mesmo valor até 15 dias do vencimento (a Moradia › Parcela do apartamento da conta da casa, fase 3). Excluir a despesa ligada volta a parcela para em aberto.
  - Corrigir e excluir a parcela, auditados.
- **Amortização extra**: data, valor, modalidade (reduzir o prazo ou a parcela), a conta corrente de onde sai e, opcional, o saldo devedor informado pela Caixa depois. O app lança a transferência da conta corrente para a conta do financiamento (G34); excluir a amortização arquiva a transferência. Pode vir da reserva Amortização do financiamento (o resgate da caixinha, UC-50, e depois esta amortização).
- **Divergência**: em cada amortização extra com saldo informado, a tela mostra o saldo calculado no dia (G33) e a diferença, para conferir.

## Fase 6 — especificação dos casos de uso

> Escrita no início da fase 6 (2026-11-30). Tabelas e funções em [04, seção 21](../04-banco-de-dados.md#21-fase-6-relatórios-e-refinamentos). Decisões do Davi nesta data:
>
> - **Relatórios** numa tela nova, com três visões: **despesas por categoria**, **evolução mês a mês** e **receitas por fonte**. Cartões, investimentos, reservas, financiamento e previsto × realizado já têm tela própria e não se repetem.
> - **CSV só dos lançamentos** (com os filtros da lista); os relatórios ficam na tela.
> - **Auditoria como "Histórico" no próprio registro**, sem tela geral.
> - **PWA instalável no celular, sem offline**: os dados vêm sempre do servidor.

### Regras gerais da fase 6

| # | Regra |
|---|---|
| G36 | **Relatórios pela mesma base do painel**: competência; só `expense` e `income`; despesa = a parte do casal depois das divisões (UC-41), dos reembolsos (UC-42) e das baixas (UC-43). Transferências, aportes, resgates, ajustes e pagamentos de fatura ficam fora |
| G37 | **Privacidade (P2) nos relatórios, no CSV e no histórico**: a mesada (e a receita privada) do outro aparece só como uma linha por mês ("Mesada — Josy"), sem subcategoria e sem conta; no CSV e no histórico, os lançamentos privados do outro não aparecem, como na lista |
| G38 | **Filtro de pessoa = dono da conta**: Davi, Josy ou Casal (conta sem dono). O filtro de conta escolhe uma conta; os dois juntos se somam (E) |
| G39 | **Cada um muda só a visibilidade da própria mesada.** A marcação de privada é da subcategoria inteira; mudá-la, nos dois sentidos, é recusado se a subcategoria tem lançamento ativo em conta da outra pessoa (`SUBCATEGORY_USED_BY_OTHER_OWNER`) |

### UC-61 Gerar relatórios

- Tela **Relatórios** (menu principal): **período** de um mês a outro (padrão: os últimos 12 meses até o atual) e os filtros **pessoa** e **conta** (G38). Três abas:
  - **Despesas por categoria**: total do período por categoria, com o % do total e a média por mês; ao abrir, as subcategorias. A mesada do outro é uma linha só (G37).
  - **Evolução**: por mês, receitas, despesas e saldo (receitas − despesas), com uma barra simples; e, escolhendo uma categoria de despesa, o total dela mês a mês.
  - **Receitas por fonte**: total do período por subcategoria de receita (salário, benefício, rendimentos, outros), com o % e o mês a mês; as receitas em conta de benefício (Caju) aparecem destacadas, como no painel (UC-45).
- Mês sem lançamento entra com zero (a média divide pelos meses do período).
- O período vai até 36 meses. Guia de uso: [relatórios](../../guias/relatorios.md).

### UC-62 Exportar CSV dos lançamentos

- Na lista de lançamentos, **Exportar CSV** com os filtros atuais (mês, conta, tipo, busca). Uma linha por item (o lançamento sem itens, como transferência ou ajuste, vira uma linha).
- Colunas: data, competência, conta, tipo, descrição, categoria, subcategoria, valor do item, valor do lançamento, parcela (n/N), dividido com (pessoas e valores).
- Formato para o Excel em português: separador `;`, vírgula decimal, UTF-8 com BOM, datas `dd/mm/aaaa`.
- Privacidade (G37): só o que a pessoa vê na lista. Guia de uso: [relatórios](../../guias/relatorios.md#exportar-os-lançamentos-csv).
- Rota `GET /api/transactions/export` (mesmos filtros da lista), que responde o arquivo direto (`lancamentos-AAAA-MM.csv`).

### UC-63 Consultar auditoria (histórico no registro)

- **Histórico** no lançamento, na transferência, na conta, na reserva, na caixinha (movimentos e retratos) e no contrato do financiamento: quem criou, alterou ou excluiu, quando e o que mudou (campo: antes → depois), com os nomes dos campos em português e os valores formatados (R$, datas, nomes de conta e subcategoria).
- Só os registros que a pessoa pode ver (G37). Senhas e tokens nunca entram no log (já é assim).
- Cada **gravação** é um evento (o que mudou no lançamento e nos itens juntos), com quem gravou; a edição que regrava os itens sem mudá-los não aparece. Arquivar aparece como "excluiu".
- Na conta do outro, os itens da mesada não aparecem e, se o lançamento tem algum, o valor dele também não (somaria a parte privada).
- O log continua só de inserção; a tela só lê. Até 200 linhas por registro.
- Guia de uso: [relatórios](../../guias/relatorios.md#histórico).

### UC-64 Gerenciar notificações

- A central, as preferências por tipo e o e-mail-resumo diário já existem (UC-38).
- **Novo aviso** `investment_snapshot_missing`: no último dia do mês, para quem tem caixinha sem retrato naquele mês, "Registre o saldo da caixinha X" (sem o retrato, o mês fica sem rendimento, UC-52). Vai para o dono da caixinha (os dois, se for do casal) e leva à tela da caixinha. Some sozinho quando o retrato do mês é registrado; o do mês anterior fica aberto até o dia 5 do mês seguinte (o retrato pode ser registrado no começo do mês). E-mail: sim, por padrão (Configurações › Avisos: "Saldo da caixinha a registrar").

### UC-60 Ver painel do mês (completo)

- **Revisto em 2026-12-07** (o Início repaginado; vale no lugar da versão simples e das faturas de cartão):
  - **Saldo do mês** com duas leituras. **Real** (padrão): as partes das pessoas ainda em aberto no mês contam como despesa do casal. **Se pagarem no mês**: as despesas só com a parte do casal (como se as pessoas já tivessem pagado). Receitas e o detalhe renda/benefícios não mudam.
  - **Despesas por categoria** e, abaixo, **receitas por categoria** em gráficos de barras verticais: a altura vai até um topo de eixo redondo; passar o mouse ou tocar mostra o valor e o % do total; tocar numa categoria abre as subcategorias dela ("Todas as categorias" volta); ordenar por **maior valor** ou pela **ordem das categorias**; **bolso x benefício** empilha a parte que passou pelo Caju. A mesada do outro continua uma barra só, que não abre.
  - Um seletor **Barras | Pizza** troca os dois gráficos ao mesmo tempo; o navegador lembra a escolha (sem armazenamento, abre em barras). A pizza é uma rosca com as **5 maiores** categorias e o resto em **Outras**; o centro mostra o total ou o valor e o % do item ativo; a legenda ao lado lista **todas** as categorias, na ordem escolhida, e tocar num item abre as subcategorias ("Outras" e a mesada do outro não abrem). Bolso x benefício só existe nas barras.
  - **A receber**: do mês e atrasado (UC-44).
  - **Patrimônio** (G35) com **Hoje** e **Se pagarem tudo** (soma tudo o que as pessoas devem, já abatido o crédito delas).
  - **Reservas** com o saldo e o % do alvo.
  - Saíram do Início: contas a vencer, orçamento do mês, cartões e o saldo de cada conta (ficam em Planejamento, Contas e na tela do cartão).

### UC-65 Escolher a aparência

- Em Configurações › Aparência, cada um escolhe entre **Automático** (um tema claro e um escuro, que o app alterna junto com o sistema) e **Fixo** (sempre o mesmo tema), entre todos os temas do DaisyUI. Padrão: automático, com `light` e `dark`.
- A escolha vale para a conta (qualquer aparelho) e fica também no aparelho, para o app abrir já no tema certo. Clicar aplica na hora e salva; se o servidor recusar, volta ao tema anterior.
- Não há tema próprio do app: as cores vêm só do tema escolhido.

### PWA

- Manifesto (`manifest.webmanifest`: nome, ícones "R$" em grafite, cor neutra) para **instalar no celular** (Android e iOS: "Adicionar à tela inicial"), abrindo em tela cheia no Início. Guia: [instalar no celular](../../guias/instalar-no-celular.md).
- Sem modo offline: sem internet, o app mostra a mensagem de erro de sempre.
