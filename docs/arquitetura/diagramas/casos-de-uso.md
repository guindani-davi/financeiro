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
    end

    U --- UC10
    U --- UC11
    U --- UC12
    U --- UC14
    U --- UC15
    U --- UC16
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
        UC18([UC-18 Gerenciar faturas e parcelamentos])
    end

    U --- UC20
    U --- UC23
    U --- UC24
    U --- UC26
    U --- UC18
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

## Fase 1 — especificação dos casos de uso

> Escrita no início da fase 1 (2026-11-22). Tabelas, funções SQL e restrições em [04, seção 14](../04-banco-de-dados.md#14-fase-1-contas-categorias-e-transações). Os CRUDs seguem o [fluxo padrão de requisição](sequencia/requisicao-padrao.md).

### Regras gerais da fase 1

| # | Regra |
|---|---|
| G1 | **Quem pode alterar**: numa conta **com dono**, só o dono lança, edita ou exclui transações. Numa conta **do casal** (sem dono), os dois. **Exceção: transferências**, que qualquer um dos dois registra, edita ou exclui (não têm itens nem parte privada, e um Pix entre os dois sempre toca a conta do outro). Ver é sempre permitido aos dois, com a privacidade da mesada (UC-17). |
| G2 | **Tipos de transação nesta fase**: `expense`, `income`, `transfer` e `adjustment`. Os demais (`card_bill_payment`, `investment_*`, `refund`) chegam nas fases que os usam (2, 5 e 4). |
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
  - Origem `manual` em todas as contas desta fase; a ligação com o Open Finance chega na fase 2.
- **Telas**: lista de contas agrupada por dono (ativas primeiro, com saldo atual), formulário de cadastro e edição, ação de arquivar.

### UC-11 Gerenciar categorias e subcategorias

- **Carga inicial por migration**: as duas árvores da [especificação, 5.2](../../especificacao.md#52-categorias-e-subcategorias), com `Mesada › Mesada básica` e `Mesada › Mesada extra` privadas. Na migration, "Salário Noiva" vira "Salário Josy".
- Criar, renomear, reordenar e arquivar categorias e subcategorias. Arquivar uma categoria esconde as subcategorias dela sem mexer nelas: subcategoria ativa é a não arquivada **numa categoria ativa**, e tudo volta ao reativar a categoria.
- **O tipo da categoria (despesa/receita) e a categoria de uma subcategoria não mudam.** Para "mover" uma subcategoria, cria-se outra no lugar certo e usa-se a **reclassificação**: os itens da antiga passam para a nova (operação atômica, auditada). A antiga pode então ser arquivada.
  - A reclassificação entra no PR 4, junto com os itens das transações. Só vale entre subcategorias do mesmo tipo e com a mesma marcação de privada. Numa subcategoria privada, ela move só os itens das contas de quem pede (nunca os do outro).
- Marcações da subcategoria: `is_private` (mesada) e `is_essential` (modo Emergência, usado na fase 3). Mudar `is_private` vale também para os lançamentos antigos; a tela avisa antes de salvar.
- **Tela**: em Configurações, as duas árvores (abas no celular).

### UC-12 / UC-13 Lançar transação manual com itens

- **Campos**: conta (ativa), tipo (despesa, receita ou ajuste; transferência é o UC-14), data, competência, valor, descrição e, para despesa/receita, os **itens**.
- **Itens** (obrigatórios em despesa e receita, proibidos em ajuste):
  - cada um com subcategoria **ativa** do mesmo tipo da transação (despesa → árvore de despesas), valor maior que zero e notas opcionais;
  - a soma dos itens é igual ao valor da transação. A tela preenche o primeiro item com o valor total e recalcula o restante ao dividir;
  - itens em subcategoria **privada** só em conta com dono: a mesada é sempre de alguém.
- **Arquivar (excluir)** é uma atualização simples de `archived_at` com o `updatedAt` lido; não precisa de função SQL.
- **Edição**: troca os itens inteiros numa operação atômica (o log de auditoria guarda o antes e o depois). Itens que já usavam uma subcategoria hoje arquivada podem continuar com ela.
- `original_description` guarda a descrição do momento do lançamento e não muda (na fase 2 ela será a descrição do banco).
- **Erros de negócio**: soma dos itens diferente do valor; subcategoria de outro tipo ou arquivada; item privado em conta do casal; conta arquivada; data anterior ao saldo inicial; sem permissão (G1).

### UC-14 Registrar transferência entre contas

- **Campos**: conta de origem, conta de destino (diferentes e ativas), data, competência, valor e descrição.
- Grava **duas transações** do tipo `transfer` ligadas pelo mesmo `transfer_id`: saída na origem e entrada no destino, mesma data e competência, numa operação atômica.
- Editar ou excluir uma ponta age sempre sobre **as duas**.
- Não entra em receita nem despesa. Transferir para uma conta de investimento ou para um cartão é permitido nesta fase como transferência simples; as fases 2 e 5 trazem os tipos específicos (pagamento de fatura, aporte).

### UC-15 Anexar comprovante

- Na tela da transação: enviar, listar, baixar e excluir anexos (PDF, JPG, PNG ou HEIC).
- **Limite de 4 MB por arquivo**: é o máximo que uma função da Vercel aceita no corpo da requisição (4,5 MB). A tela reduz fotos antes do envio para caber.
- O back-end confere o tipo pelo **conteúdo** do arquivo (não pelo nome nem pelo cabeçalho), grava no bucket privado com caminho gerado e só então registra o anexo. Se o registro falhar, apaga o arquivo enviado.
- Download por **URL assinada de 5 minutos**, gerada só para quem pode ver a transação inteira.
- Quem pode anexar ou excluir: as mesmas pessoas que podem editar a transação (G1). Excluir arquiva o registro; o arquivo fica no bucket.
- **Privacidade**: anexos de uma transação com qualquer item privado ficam invisíveis para o outro usuário (o comprovante mostraria a compra inteira).

### UC-16 / UC-17 Consultar transações com privacidade da mesada

- **Lista** paginada, mais recente primeiro, com filtros: competência (padrão: mês atual) ou intervalo de datas, conta, dono, tipo, subcategoria e texto na descrição.
- **Detalhe**: dados, itens, anexos e a outra ponta (transferência).
- **Privacidade (P2)**, aplicada quando quem vê não é o dono da conta:
  - itens em subcategoria privada são removidos;
  - se **todos** os itens forem privados, a transação não aparece (nem na lista, nem no detalhe, nem na busca: o detalhe responde 404);
  - numa transação mista, o valor exibido é a soma dos itens visíveis, sem indicar que existe outra parte;
  - filtrar por uma subcategoria privada não traz nada do outro;
  - anexos: ver UC-15.
- **Saldos de conta** continuam com o valor real (incluem a mesada).
- A regra roda em **dois lugares, testados juntos**: o filtro de linhas fica na função SQL da lista (para a paginação e o total ficarem certos) e a remoção dos itens fica no `AllowancePrivacyPolicy`. Um teste de integração cobre os dois com os mesmos casos.

### UC-60 Ver painel do mês (versão simples)

- Mês escolhido (padrão: o atual), por **competência**:
  - **receitas**, **despesas** e **saldo do mês**, só com `expense` e `income` (transferências e ajustes ficam fora);
  - despesas **por categoria**, com as subcategorias ao abrir;
  - **mesada** do outro usuário como uma linha só na lista de despesas ("Mesada — Josy: R$ 420"); a própria mesada aparece na categoria Mesada, com o detalhe. As linhas sempre somam o total de despesas. Uma receita marcada como privada segue a mesma regra ("Privado — {nome}");
  - **saldo atual de cada conta** ativa.
- Sem orçamento, compromissos, reservas e valores a receber, que chegam nas fases 3 a 5.

## Catálogo

| ID | Caso de uso | Fase | Diagrama de sequência |
|---|---|---|---|
| UC-01 | Entrar | 0 | [auth-login](sequencia/auth-login.md) |
| UC-02 | Renovar sessão | 0 | [auth-refresh](sequencia/auth-refresh.md) |
| UC-03 | Sair | 0 | [auth-logout](sequencia/auth-logout.md) |
| UC-04 | Solicitar redefinição de senha | 0 | [auth-password-reset](sequencia/auth-password-reset.md) |
| UC-05 | Redefinir senha | 0 | [auth-password-reset](sequencia/auth-password-reset.md) |
| UC-06 | Ver e encerrar sessões | 0 | — (CRUD) |
| UC-10 | Gerenciar instituições e contas | 1 | — (CRUD; regras abaixo) |
| UC-11 | Gerenciar categorias e subcategorias | 1 | — (CRUD; regras abaixo) |
| UC-12, UC-13 | Lançar transação manual com itens | 1 | [tx-lancar-com-itens](sequencia/tx-lancar-com-itens.md) |
| UC-14 | Registrar transferência entre contas | 1 | [tx-transferencia](sequencia/tx-transferencia.md) |
| UC-15 | Anexar comprovante | 1 | [tx-anexo](sequencia/tx-anexo.md) |
| UC-16, UC-17 | Consultar transações (com privacidade da mesada) | 1 | [tx-listar-com-privacidade](sequencia/tx-listar-com-privacidade.md) |
| UC-18 | Gerenciar faturas e parcelamentos | 2 | — (regras na fase 2, abaixo) |
| UC-60 | Ver painel do mês (versão simples) | 1 | [painel-do-mes](sequencia/painel-do-mes.md) |
| UC-20 | Conectar conta via Open Finance | 2 | [of-conectar](sequencia/of-conectar.md) |
| UC-21, UC-22 | Sincronizar transações e aplicar regras | 2 | [of-sincronizar](sequencia/of-sincronizar.md) |
| UC-23 a UC-26 | Revisar, regras, casamentos e log | 2 | — (seguem o fluxo padrão; regras abaixo) |
| UC-30 a UC-38 | Planejamento | 3 | a fazer no início da fase 3 |
| UC-40 a UC-46 | Terceiros e benefícios | 4 | a fazer no início da fase 4 |
| UC-50 a UC-56 | Patrimônio | 5 | a fazer no início da fase 5 |
| UC-61 a UC-64 (e UC-60 completo) | Relatórios e configurações | 6 | a fazer no início da fase 6 |

## Fase 2 — especificação dos casos de uso

> Escrita no início da fase 2 (2026-11-23), depois da inspeção dos dados reais do Meu Pluggy ([guia](../../guias/pluggy-inspecao.md)). Tabelas e funções em [04, seção 16](../04-banco-de-dados.md#16-fase-2-open-finance).

### O que a inspeção mostrou (Nubank e Itaú do Davi, 90 dias)

| Tema | Resultado |
|---|---|
| Transações | `GET /v2/transactions` com cursor (o `GET /transactions` antigo responde **410** para aplicações novas). Tudo veio numa página só (até ~300 em 90 dias) |
| Sinal | Conta corrente: entrada `+`, saída `−` (igual ao app). **Cartão: compra `+`, pagamento e estorno `−`** (o contrário do app) |
| Pendentes | 64 de 304 transações vieram `PENDING`; o resto, `POSTED` |
| Parcelas | `creditCardMetadata`: número e total de parcelas, data da compra, `billId` (fatura já fechada) ou `billForecastDate` (prevista). Cada parcela é uma transação |
| Faturas | `GET /bills` funciona: fechamento, vencimento, total, mínimo e pagamentos feitos |
| Classificação do banco | `category`/`categoryId` em 100% das transações; `operationType` (`PIX`, `PAGAMENTO_FATURA`, `RESGATE_APLIC_FINANCEIRA`, `RENDIMENTO_APLIC_FINANCEIRA`, `ESTORNO`, `TED`, `BOLETO`...) |
| Pix | Documento da contraparte em ~70% dos Pix; nome raramente |
| Caixinhas | Vêm em `GET /investments` como CDB (saldo, aplicado, impostos); aplicações e resgates aparecem no extrato da conta |
| Descrição | `description` é igual a `descriptionRaw`: o provedor não limpa o texto |
| Conector | Sempre "MeuPluggy": a API não diz o banco. A instituição é escolhida no cadastro da conexão |
| Consentimento | Expira em 1 ano (`consentExpiresAt`) |

Falta conferir os bancos da Josy (Itaú, Santander, Mercado Pago). Se algum vier diferente (ex.: sinal do cartão), o mapeamento ganha uma exceção por instituição; o modelo não muda.

### Regras gerais da fase 2

| # | Regra |
|---|---|
| G8 | **Cada um com as suas credenciais.** Davi e Josy cadastram, cada um, o Client ID e o Client Secret da própria aplicação Pluggy e os `itemId`s das próprias conexões. O secret fica cifrado (AES-256-GCM) e nunca volta para a tela. Ninguém vê nem usa as credenciais do outro |
| G9 | **Importa só contas vinculadas.** Cada conta do Pluggy é ligada a uma conta do app (existente ou nova) do mesmo dono. Conta não vinculada é ignorada |
| G10 | **Importa a partir do saldo inicial.** Só entram transações com data a partir do `opening_balance_date` da conta, para o saldo do app continuar sendo saldo inicial + transações. A sincronização compara o saldo do app com o do banco e avisa quando diverge |
| G11 | **Idempotente.** A chave é `(source, external_id)`: rodar a sincronização de novo não duplica nada |
| G12 | **O que veio do banco não se apaga.** Descrição, categoria e dados originais ficam imutáveis; os ajustes vão para campos próprios. Pendente que some do banco vira `canceled` (some das listas e do saldo, fica no histórico) |
| G13 | **A caixa de entrada é do dono.** Uma transação importada e ainda não revisada só aparece para o dono da conta (ela ainda não tem itens, e poderia ser mesada). O saldo da conta já a inclui |
| G14 | **Sinal do app.** No cartão, o valor do Pluggy é invertido na importação: compra vira negativa, pagamento e estorno viram positivos |

### UC-20 Conectar conta via Open Finance

- **Credenciais** (Configurações › Open Finance): Client ID e Client Secret. O app testa na hora (`POST /auth`) e só grava se funcionarem. Trocar o secret é cadastrar de novo.
- **Conexão**: `itemId` copiado do painel do Pluggy (a API do uso pessoal não lista os itens) + a instituição. O app lê o item e mostra status e validade do consentimento.
- **Vincular contas**: o app lista as contas do Pluggy daquela conexão (tipo, final do número) e, para cada uma, a pessoa escolhe "vincular a uma conta existente" (só as dela, do mesmo tipo) ou "criar conta nova" (com o saldo do banco como saldo inicial, na data de hoje). Pode deixar de fora.
- **Consentimento vencido ou erro**: a conexão fica em erro, o app avisa no Início e indica refazer a autorização no painel do Pluggy. Se o `itemId` mudar, a pessoa atualiza o cadastro; as contas vinculadas continuam.

### UC-21 Sincronizar transações

- **Quando**: cron diário da Vercel (de manhã, depois da atualização automática do Meu Pluggy), botão "Sincronizar agora" por conexão (relê o Pluggy; não força o banco a atualizar) (o webhook `item/updated` ficou para depois: ver o diagrama de sequência da sincronização).
- **O quê**: para cada conexão ativa de cada usuário, lê o item, as contas vinculadas, as transações desde a última sincronização menos 10 dias (ou desde o saldo inicial, na primeira) e as faturas dos cartões.
- **Gravação**: upsert por `external_id`. Transação nova entra `review_status = pending`, já com o tipo sugerido (UC-22) e sem itens. Transação já revisada nunca é reclassificada pela sincronização; só o status do banco (`pending` → `posted`) e o valor de um pendente podem mudar.
- **Pendentes que sumiram** da janela consultada viram `canceled`.
- **Log** (`sync_runs`): início, fim, contagens (novas, atualizadas, canceladas) e erro. Visível em Configurações › Open Finance.

### UC-22 Aplicar regras automáticas

- Na importação, cada transação nova recebe um **tipo sugerido** pelo `operationType` e pela conta:
  - `PAGAMENTO_FATURA` na conta corrente e o crédito correspondente no cartão → pagamento de fatura;
  - `RESGATE_APLIC_FINANCEIRA` e aplicações → movimento de investimento;
  - `RENDIMENTO_APLIC_FINANCEIRA` → receita (Outras receitas › Rendimentos);
  - `ESTORNO` → estorno;
  - o resto: despesa ou receita pelo sinal.
- Depois, as **regras do usuário** (UC-24), em ordem de prioridade: a primeira que casar (e cuja ação sirva à transação: despesa só em saída, subcategoria do tipo certo) define tipo e subcategoria e, se a regra mandar e a transação ficar completa, marca como revisada.
- Valem só para transações **novas** na sincronização. Para as que já estão na caixa de entrada, "Aplicar regras" (Configurações › Regras ou A revisar) classifica as que ainda não têm itens.

### UC-23 Revisar caixa de entrada

- **A revisar** (`/transactions/inbox`): as importadas com `review_status = pending` das contas do usuário, de todos os meses, mais recentes primeiro. O Início avisa quantas esperam e Lançamentos tem o atalho.
- **Revisar uma** (`/transactions/:id/review`, `POST /api/transactions/:id/review`): conta, data e valor são do banco e ficam travados (G12). A pessoa confirma o tipo (despesa só para saída, receita só para entrada; fatura, aplicação, resgate e estorno nos dois sentidos), divide em itens quando é despesa/receita, ajusta competência e descrição e anexa comprovante. A mesma tela reedita uma importada já revisada. Só o dono da conta revisa; para o outro, a tela é só leitura.
- **Em lote** (`POST /api/transactions/review-batch`): várias despesas (ou receitas) recebem a mesma subcategoria, com um item do valor inteiro; ou confirma-se o tipo das que não levam itens. Tudo é validado antes de gravar a primeira.
- Importada não é editada pela rota comum nem excluída (`IMPORTED_TRANSACTION_LOCKED`): o saldo deixaria de bater com o banco.
- **Painel**: despesas e receitas importadas ainda sem itens entram no total do mês como "A classificar" (as do outro, "A classificar — {nome}", só com o total).
- No topo de **A revisar** aparecem as sugestões de casamento (UC-25).

### UC-24 Gerenciar regras

- Regra = condições + ações + prioridade + ativa.
- **Condições** (todas precisam casar): conta, texto na descrição (contém), categoria do Pluggy, documento da contraparte do Pix, faixa de valor, entrada ou saída.
- **Ações**: tipo, subcategoria (vira o item único da transação) e "marcar como revisada".
- Regras são do casal (as duas pessoas veem e editam), **exceto as que levam a uma subcategoria privada**: essas só aparecem e valem para quem as criou (decidido no PR 5: a regra revelaria o que a pessoa compra com a mesada). Quem aponta uma regra para a mesada passa a ser o dono dela.
- Na revisão, "Criar regra a partir desta transação" abre o formulário já com descrição, conta, sentido, categoria do banco, documento da contraparte, tipo e subcategoria.

### UC-25 Casar transferências e faturas

- **Transferência entre contas do casal**: uma saída e uma entrada de mesmo valor, em contas conectadas diferentes, com até 2 dias de diferença → sugestão de transferência. Aceita, as duas pontas viram uma transferência (UC-14).
- **Pagamento de fatura**: `PAGAMENTO_FATURA` na conta corrente e o crédito "Credit card payment" no cartão, de mesmo valor → sugestão de pagamento de fatura, ligado à fatura (UC-18).
- **Lançamento manual equivalente**: transação manual sem `external_id` na mesma conta, mesmo valor, até 3 dias de diferença → sugestão de casar (a manual é substituída pela importada, herdando itens e anexos).
- Tudo é **sugestão** (no topo de **A revisar**), com **Aceitar** e **Ignorar**; a sugestão ignorada não volta para quem ignorou (`match_dismissals`).
- **Quem vê**: só pares de transações que a pessoa vê, com alguma ponta ainda a revisar e ao menos uma ponta numa conta dela.
- **Quem aceita**: a transferência, qualquer um dos dois (G1); pagamento de fatura e lançamento repetido, só quem pode alterar as duas pontas.
- **Janelas usadas** (PR 7): transferência até 2 dias, pagamento de fatura até 5 dias (com uma das pontas já sugerida como pagamento de fatura), lançamento repetido até 3 dias. O pagamento de fatura casado ainda não é ligado a uma fatura específica: a fatura já traz o que foi pago.

### UC-26 Ver log de sincronização

- Por conexão: status, última sincronização, validade do consentimento e as últimas execuções com as contagens e o erro (em pt-BR).
- Saldo do app × saldo do banco por conta vinculada, com o aviso de divergência (G10).

### UC-18 Gerenciar faturas e parcelamentos

- **Faturas** vêm do Pluggy (`/bills`): competência = mês do vencimento, fechamento, vencimento, total, mínimo, pagamentos. Status no app: aberta, fechada, paga (pela soma dos pagamentos ligados).
- **Competência das compras no cartão** = competência da fatura em que caem (`billId` ou `billForecastDate`), não a data da compra.
- **Parcelamentos**: parcelas com o mesmo cartão, data da compra, total de parcelas e valor formam uma **compra parcelada** (sem a data da compra, vale a descrição sem o "PARC 03/10"). A lista de lançamentos mostra "parcela 3/10"; a tela **Faturas e parcelas** do cartão (Contas › cartão) mostra as compras com as parcelas que faltam e o **saldo futuro comprometido**.
- **Privacidade**: faturas e o total comprometido aparecem para os dois; a lista de compras parceladas, só para o dono do cartão (as descrições podem ser da mesada).
- **Pagamento da fatura**: tipo `card_bill_payment` nas duas pontas (sai da conta corrente, reduz a dívida do cartão), ligado à fatura. Não conta como despesa: as despesas são as compras.
