# Especificação — Controle Financeiro do Casal

> Versão 0.6 — 2026-11-29 · Status: **revisada; pendências técnicas em aberto**
>
> - 0.2: rateio de um gasto entre várias pessoas (seção 5.12).
> - 0.3: decisões da revisão: privacidade da mesada só pelo total mensal, e-mail como canal externo, ambientes local + produção, backups, domínio da Vercel, código e banco em inglês, autenticação no modelo do `base-saas` (2FA adiado), bcrypt + pepper, sem ESLint.
>
> - 0.4 (2026-11-26, início da fase 3): orçamento só por categoria, com valor em emergência por linha; sobra da mesada não desconta estouro; os dois alteram as mesadas; vínculo de pagamento com compromisso por sugestão; destinar sobra da mesada passa para a fase 5.
> - 0.5 (2026-11-27, início da fase 4): Caju manual com lançamento rápido; rateio de compra parcelada vale para todas as parcelas; excedente de reembolso escolhido na hora (crédito da pessoa ou receita); estorno sem pessoa abate o gasto no mês dele.
> - 0.6 (2026-11-29, início da fase 5): uma conta de investimento por caixinha (a Turbo é o dinheiro da fatura; a comum, a reserva de emergência); caixinhas novas aparecem para vincular; a conexão da Josy no Pluggy (Reserva Itaú) fica por último; financiamento da Caixa ativo, lançado à mão; sobra da mesada destinada a uma reserva ligada a um aporte real.
>
> Decisões ainda em aberto aparecem como **⚠️ Pendência** ao longo do texto e estão reunidas na [seção 13](#13-pendências-e-decisões).

---

## 1. Visão geral

Aplicação web para o casal (Davi e a noiva) controlar entradas, despesas, cartões, benefícios, investimentos, reservas e o financiamento do apartamento. Os dados dos bancos são importados automaticamente via Open Finance e revisados no app.

### 1.1 Objetivos
- Registrar **todas** as entradas e saídas do casal, com o mínimo de digitação, usando importação automática.
- Mostrar, para cada mês, o **previsto x realizado** por categoria e o orçamento.
- Controlar **contas da casa** com vencimento, quem pagou e comprovante.
- Controlar **reembolsos de terceiros** (ex.: gastos do pai do Davi).
- Acompanhar **investimentos e reservas** com valores exatos, batendo centavo por centavo com o banco.
- Acompanhar o **financiamento** do apartamento (SAC, Caixa) e as amortizações.

### 1.2 Fora de escopo (por enquanto)
- Uso por outras pessoas ou casais (o app é exclusivo dos dois).
- Execução de pagamentos ou transferências pelo app (o app só registra).
- Declaração de imposto de renda.

---

## 2. Princípios

| # | Princípio | Consequência no sistema |
|---|---|---|
| P1 | **O dinheiro é do casal** | Todo lançamento é visível para os dois usuários. |
| P2 | **Privacidade da mesada** | Dos gastos em subcategorias privadas, o outro usuário vê **apenas o total gasto no mês**. Nada de lançamentos, datas, descrições, estabelecimentos, subcategorias, notas ou anexos. A privacidade vale dentro do app (não há criptografia por usuário). |
| P3 | **Histórico é sagrado** | Nada que tenha histórico é apagado: é **arquivado**. Valores que mudam com o tempo têm **vigência**. |
| P4 | **Flexibilidade** | Contas, categorias, mesadas, orçamentos, reservas e compromissos podem ser criados, alterados e arquivados pelo app, sem mexer em código. |
| P5 | **Auditoria total** | Toda tabela registra quem criou e quem alterou, e quando. Toda alteração fica num log. |
| P6 | **Exatidão** | Valores monetários são armazenados como **inteiros em centavos**. Saldos de investimento vêm da fonte (banco), não de estimativa. |
| P7 | **Segurança máxima** | O app está exposto na internet: autenticação forte, nenhum acesso direto ao banco de dados pelo navegador, segredos criptografados. 2FA entra numa fase posterior. |

---

## 3. Glossário

| Termo | Significado |
|---|---|
| **Usuário** | Davi ou a noiva. Cada um tem login próprio. |
| **Instituição** | Banco ou emissor: Nubank, Itaú, Santander, Mercado Pago, Caju, Caixa. |
| **Conta** | Onde o dinheiro está ou por onde passa. Tem um **dono** (usuário) e um **tipo** (corrente, cartão de crédito, investimento, benefício ou financiamento). |
| **Transação** | Um movimento numa conta (vem do banco ou é lançado à mão). |
| **Item da transação** | A parte classificada de uma transação. Uma transação pode ser dividida em vários itens (ex.: mercado = parte Alimentação, parte Mesada). |
| **Categoria / Subcategoria** | Classificação em dois níveis. Há uma árvore para despesas e outra para receitas. |
| **Competência** | O mês ao qual um valor pertence nos relatórios e no orçamento. |
| **Compromisso** | Algo recorrente e esperado (conta de luz, condomínio, salário, aulas) com vencimento e valor fixo ou estimado. |
| **Ocorrência** | A instância mensal de um compromisso (ex.: "Condomínio — nov/2026"). |
| **Pessoa** | Um terceiro com quem há valores a receber (ex.: pai do Davi, amigos). |
| **Rateio** | A divisão de um item de despesa entre o casal e uma ou mais pessoas. Cada parte de pessoa é um valor esperado de reembolso. |
| **Reserva** | Um objetivo financeiro (reserva de emergência, amortização) composto por uma ou mais contas de investimento. |
| **Modo do mês** | Normal ou Emergência. Define quais linhas do orçamento valem. |

---

## 4. Usuários e autenticação

- Exatamente **dois usuários**. **Não existe cadastro público**: os usuários são criados por seed ou comando administrativo.
Modelo de autenticação igual ao do `base-saas`, com as correções listadas em [referencia-base-saas.md](referencia-base-saas.md) (seção 4):

- Login com **e-mail + senha**. Senha com **bcrypt + pepper** (custo maior em produção).
- **Access token JWT** de curta duração, validado por um guard global. Rotas abertas usam o decorator `@Public()`.
- **Refresh token** aleatório, guardado no banco **só como hash**, com rotação a cada uso, expiração e revogação.
- **Redefinição de senha por e-mail** (Resend), com token de uso único guardado como hash, expiração curta e revogação de todas as sessões ao trocar a senha. A resposta é a mesma para e-mail existente ou não (não revela quem é cadastrado).
- **Limite de tentativas** de login, com bloqueio temporário após falhas consecutivas.
- Tela "Minhas sessões" (refresh tokens ativos) para ver e encerrar sessões.
- Registro de logins (sucesso e falha) no log de auditoria.
- **Transporte**: access token no header `Authorization`, guardado só na memória do front. Refresh token em **cookie `HttpOnly`/`Secure`/`SameSite=Strict`**, com proteção CSRF por cabeçalho próprio ([arquitetura 02, seção 8](arquitetura/02-backend.md#8-autenticação-e-contexto-da-requisição)).
- **Fase posterior**: 2FA por TOTP com códigos de recuperação.

---

## 5. Requisitos funcionais

### 5.1 Instituições e contas

- Cadastro de **instituições** e **contas**. Cada conta tem: dono, instituição, tipo, apelido, moeda (BRL), saldo inicial com data, origem (Open Finance ou manual) e `archived_at`.
- Tipos de conta: `checking`, `credit_card`, `investment`, `benefit`, `financing`.
- Contas arquivadas somem dos formulários, mas continuam em relatórios e históricos.

**Carga inicial:**

| Dono | Instituição | Conta | Tipo | Origem prevista |
|---|---|---|---|---|
| Davi | Nubank | Conta Nubank | corrente | Open Finance |
| Davi | Nubank | Cartão Nubank | cartao_credito | Open Finance |
| Davi | Nubank | Caixinha Turbo (reserva) | investimento | ⚠️ Open Finance ou manual |
| Davi | Itaú | Conta Itaú | corrente | Open Finance |
| Davi | Itaú | Cartão Itaú (em descontinuação) | cartao_credito | Open Finance |
| Noiva | Itaú | Conta Itaú | corrente | Open Finance |
| Noiva | Itaú | Reserva Itaú | investimento | ⚠️ Open Finance ou manual |
| Noiva | Santander | Cartão Santander | cartao_credito | Open Finance |
| Noiva | Mercado Pago | Cartão Mercado Pago | cartao_credito | Open Finance |
| Noiva | Caju | Caju (VA/VR) | beneficio | ⚠️ provavelmente manual |
| Casal | Caixa | Financiamento do apartamento | financiamento | manual |

> A noiva pretende unificar tudo no Itaú em 2027: basta arquivar as contas antigas e criar as novas.

### 5.2 Categorias e subcategorias

- **Dois níveis**: Categoria → Subcategoria. Na interface aparece como "Categoria › Subcategoria".
- **Duas árvores** independentes: **despesas** e **receitas**.
- **Unicidade**: o nome da subcategoria é único **dentro da sua categoria** (`UNIQUE (category_id, lower(name))`), e o nome da categoria é único dentro do seu tipo. Assim, "Saúde › Outros" e "Pet Shop › Outros" podem coexistir.
- Cada item de transação aponta para o **ID da subcategoria**; a categoria é deduzida dela.
- Atributos da subcategoria:
  - `is_private` (bool): ativa a regra de privacidade P2 (ex.: Mesada).
  - `is_essential` (bool): usada no modo Emergência (seção 5.8).
- **Uma subcategoria não troca de categoria.** Para "mover", cria-se uma nova e o usuário escolhe se reclassifica os itens antigos (a reclassificação fica auditada).
- Renomear é permitido (o histórico passa a exibir o novo nome). Arquivar esconde dos formulários.

**Carga inicial (despesas):**

| Categoria | Subcategorias |
|---|---|
| Moradia | Parcela do apartamento, Luz, Água, Internet, Gás, Condomínio |
| Limpeza | Limpeza |
| Alimentação | Mercado, Restaurante, Delivery *(substitui "Alimentação menos Caju"; ver 5.10)* |
| Transporte | Gasolina, Seguro do carro |
| Pet Shop | Ração, Areia, Remédios, Petiscos, Plano de saúde |
| Exercício físico | Pés, Jazz |
| Saúde | Médico, Remédios, Exames, Higiene e beleza, Barbearia |
| Mesada | Mesada básica, Mesada extra *(privadas)* |
| Outras | Celular, Streaming |

**Carga inicial (receitas):**

| Categoria | Subcategorias |
|---|---|
| Salário | Salário Davi, Salário Noiva |
| Serviços | Aulas particulares, Manutenção de computadores |
| Vendas | Venda de VA (pai) |
| Benefícios | Caju |
| Outras receitas | Cashback, Rendimentos, Outros |

> Reembolsos e estornos **não** são receita (ver 5.11).

### 5.3 Transações

Cada transação tem:
- conta, data da transação, **data de competência**, valor em centavos (com sinal: positivo = entrada na conta, negativo = saída);
- descrição original (do banco, imutável) e descrição editável;
- **origem**: `open_finance` ou `manual`, com o ID externo do provedor quando houver;
- **tipo**:

| Tipo | Exemplo | Entra em receita/despesa? |
|---|---|---|
| `expense` | Compra no mercado | Sim (despesa) |
| `income` | Salário, aulas, cashback | Sim (receita) |
| `transfer` | Pix do Davi para a noiva; conta → caixinha | **Não** |
| `card_bill_payment` | Débito na conta pagando o cartão | **Não** (a despesa está nas compras do cartão) |
| `investment_deposit` / `investment_withdrawal` | Conta → caixinha e vice-versa | **Não** (movimento de investimento) |
| `refund` | Estorno de marketplace; Pix do pai | **Não**; abate a despesa original (5.11) |
| `adjustment` | Correção de saldo | Não |

- **Itens**: uma transação de despesa ou receita é dividida em **1..N itens**, cada um com subcategoria, valor e notas. A parte de um item que será paga por terceiros é definida pelo **rateio** (5.12), sem precisar dividir o item. A soma dos itens deve ser igual ao valor da transação.
- **Pagador**: é o dono da conta. Para contas da casa, "quem pagou" = dono da conta de onde saiu o dinheiro.
- **Anexos**: comprovantes (PDF ou imagem) ligados à transação, guardados no Supabase Storage (bucket privado).
- **Status de revisão**: `pending` (chegou do banco e ninguém confirmou) ou `reviewed`.
- **Transferências** ligam as duas pontas (saída numa conta, entrada na outra) por um `transfer_id`. Quando as duas pontas vêm do Open Finance, o sistema tenta parear automaticamente (mesmo valor absoluto, datas próximas, contas do casal).
- **Lançamento manual** de qualquer tipo (dinheiro vivo, Caju se não houver integração, correções). Quando o registro do banco chegar depois, o sistema sugere **casar** com o manual em vez de duplicar.

### 5.4 Caixa de entrada e regras automáticas

- Tela principal de trabalho: lista as transações **pendentes de revisão**, as mais recentes primeiro.
- Para cada uma, o usuário confirma ou ajusta o tipo, a subcategoria, a divisão em itens, os vínculos (transferência, reembolso, compromisso, pessoa) e os anexos.
- **Regras automáticas** (editáveis), aplicadas na importação:
  - condições: conta, texto da descrição (contém / regex), contraparte do Pix (nome/documento), faixa de valor, crédito/débito;
  - ações: definir tipo, subcategoria, rateio com pessoas, vínculo com compromisso, marcar como revisada automaticamente (opcional).
  - Exemplos: "Pix recebido de [pai] com valor = valor do VA → Receita › Vendas › Venda de VA"; "IFOOD → Alimentação › Delivery".
- Ao revisar manualmente, o app oferece **"criar regra a partir desta transação"**.
- Suporte a **revisar em lote** (selecionar várias e aplicar a mesma classificação).

### 5.5 Cartões de crédito, faturas e parcelamentos

- Cada conta `credit_card` tem **faturas** (competência, data de fechamento, vencimento, valor total, status).
- As compras no cartão são despesas **na conta do cartão**, ligadas à fatura.
- **Parcelamento**: uma compra parcelada gera um registro de **compra parcelada** (valor total, nº de parcelas) e uma transação por parcela, cada uma na sua fatura. A tela mostra "parcela 3/10" e o **saldo futuro comprometido** por cartão.
- **Competência**: cada parcela conta no mês da **fatura em que cai**.
- O **pagamento da fatura** (débito na conta corrente) é do tipo `card_bill_payment` e é ligado à fatura; não conta como despesa.
- Estornos no cartão são `refund` e se ligam à compra original.

### 5.6 Compromissos recorrentes (contas da casa e entradas previstas)

Um **compromisso** descreve algo esperado e recorrente:
- nome, subcategoria, tipo (despesa ou receita), periodicidade (mensal; extensível para anual etc.);
- **dia de vencimento**;
- **tipo de valor**: `fixed`, `estimated` (sugestão = média dos últimos N meses) ou `monthly_input`;
- valor (com **vigência**: cada mudança cria uma nova versão "válida a partir de");
- responsável habitual, conta habitual, meio de pagamento (cartão, boleto, Pix, débito automático);
- `is_essential` (para o modo Emergência);
- antecedência do lembrete (ex.: 3 dias antes);
- `archived_at`.

Exemplos de despesa: parcela do apartamento (informado no mês), luz e água (estimado), internet e condomínio (fixo), streaming (fixo).
Exemplos de receita: salários (estimado), venda de VA (fixo), aulas (fixo, mas pode mudar).

**Ocorrências**: o sistema gera a ocorrência de cada mês com o valor previsto e o status (`expected`, `settled`, `overdue`, `skipped`). Quando a transação chega, o sistema sugere ligá-la à ocorrência (pela regra, pela subcategoria ou pelo valor/data). Uma ocorrência paga mostra quem pagou, de qual conta e o comprovante.

### 5.7 Lembretes e avisos

- Lembrete **X dias antes** do vencimento de cada ocorrência de despesa ainda não paga.
- Aviso de **ocorrência atrasada** (passou do vencimento sem transação ligada).
- Aviso de **fatura de cartão** perto do vencimento.
- Aviso de **transações pendentes de revisão** há mais de N dias.
- Canais: **central de notificações no app** (sempre) e **e-mail** (Resend), com preferência por tipo de aviso em cada usuário.
- Disparo por **job agendado** diário (ver 7.4).

### 5.8 Orçamento e modo Emergência

- O orçamento é definido **por mês**, **só por categoria** (decidido em 2026-11-26), com valor-limite. As linhas do orçamento têm **vigência**: definir um valor "a partir de jan/2027" não altera os meses anteriores. Cada mês herda a última versão vigente e pode ser ajustado individualmente.
- Cada linha tem também o **valor em emergência** (igual ao valor, por padrão; 0 tira a categoria).
- **Modo do mês**: `normal` ou `emergency`. No modo Emergência, as linhas usam o valor em emergência, a Mesada extra sai e os compromissos não essenciais (ex.: streaming) saem do previsto. O modo pode ser trocado a qualquer momento e a troca é auditada.
- A tela de orçamento mostra, por categoria e subcategoria: **orçado, realizado, previsto até o fim do mês** (compromissos ainda não pagos) e o **saldo**.

### 5.9 Mesada

- Cada usuário tem **mesada básica** e **mesada extra**, ambas com valor e **vigência**.
- A mesada sai da conta do próprio usuário. Os gastos são lançados nas subcategorias `Mesada › Mesada básica` e `Mesada › Mesada extra` (ambas **privadas**).
- **Privacidade (P2)**: o outro usuário vê **somente o total gasto de mesada no mês** e o comparativo com o valor da mesada (ex.: "Mesada da noiva — nov/2026: R$ 420 de R$ 500"). Nenhum lançamento individual, data, descrição, estabelecimento, subcategoria, nota, anexo ou contraparte é exibido.
  - Na lista de transações e na caixa de entrada do outro usuário, transações cujos itens são **todos** privados **não aparecem**.
  - Numa transação mista (ex.: mercado com uma parte de mesada), o outro usuário vê só a parte não privada. O valor da transação aparece reduzido, sem indicar que existe uma parte privada.
  - Saldos de conta, totais e relatórios continuam corretos. A mesada entra neles somada como uma linha única por usuário e mês ("Mesada — Davi").
  - A regra vale também para buscas, exportações, notificações e o log de auditoria.
  - O objetivo é só a transparência de que cada um está dentro da sua mesada.
- **Valores**: os dois definem e alteram as mesadas de qualquer um (decisão do casal, auditada).
- **Saldo acumulado**: o app calcula, por usuário, quanto da mesada sobrou em cada mês e o **acumulado**. O mês que estoura tem sobra zero: o estouro não desconta do acumulado (decidido em 2026-11-26).
- **Destinar sobra** (fase 5, com as reservas): o usuário pode registrar que parte do acumulado foi destinada a uma reserva (gera um aporte ligado à reserva).
- Por padrão, o que o dono da conta classificar como mesada é privado. Quem é dono do item privado é o **dono da conta** da transação.

### 5.10 Benefícios (Caju)

- O Caju é uma conta do tipo `benefit`, de **propriedade da noiva**.
- O crédito mensal entra como **Receita › Benefícios › Caju**, que é exibida **separada da renda em dinheiro**. No painel: "Renda: R$ 10.000 · Benefícios: R$ 2.000".
- Os gastos no Caju são despesas comuns (ex.: Alimentação › Mercado) na conta Caju.
- Relatórios de categoria mostram a **composição por tipo de conta**: "Alimentação: R$ 2.300 = Caju R$ 2.000 + bolso R$ 300".
- O orçamento pode ser analisado sobre o **total** ou sobre o **valor do bolso**.
- Por enquanto **manual**, com lançamento rápido no celular (decidido em 2026-11-27). Se o Caju aparecer no Meu Pluggy, a conta pode ser ligada depois.

### 5.11 Reembolsos, estornos e cashback

- **Estorno/reembolso**: é do tipo `refund`. Quando vem de uma pessoa (pai, mãe, amigos), é ligado às **partes do rateio** daquela pessoa (5.12). Quando não há pessoa (ex.: estorno de marketplace), é ligado **diretamente a um ou mais itens de despesa**. Em ambos os casos, informa-se o valor atribuído a cada vínculo.
- Relatórios mostram a despesa **líquida** (despesa − reembolsos ligados). Um reembolso nunca infla a renda.
- Um reembolso pode cobrir **vários** gastos e um gasto pode receber **vários** reembolsos parciais.
- **Cashback** é **receita** (Outras receitas › Cashback).

### 5.12 Terceiros, rateio e valores a receber

- Cadastro de **pessoas** (pai, mãe, amigos…), com `archived_at`.
- **Rateio**: qualquer item de despesa pode ter **uma ou mais partes atribuídas a pessoas**, cada uma com seu **valor esperado** de reembolso. O que não for atribuído a ninguém é a **parte do casal**. A soma das partes das pessoas não pode passar do valor do item.
- Atalhos de preenchimento:
  - **100% para uma pessoa** (ex.: um gasto que é todo do pai);
  - **dividir igualmente** entre o casal e N pessoas;
  - por **percentual** ou por **valor** em cada parte.
- **Arredondamento**: a divisão é feita em centavos e o centavo que sobra fica na parte do casal. Ex.: R$ 100,00 ÷ 3 = casal R$ 33,34 + pai R$ 33,33 + mãe R$ 33,33.
- **Exemplo — emergência do gato**: R$ 900,00 no cartão do Davi, item "Pet Shop › Remédios", rateio igual entre casal, pai e mãe. O casal fica com R$ 300,00 no relatório e no orçamento; o pai deve R$ 300,00 e a mãe deve R$ 300,00 em "A receber". Quando o Pix de cada um chegar, ele é ligado à parte daquela pessoa.
- **Compras parceladas**: o rateio definido na compra é aplicado a **cada parcela**, com o mesmo critério e a mesma regra de arredondamento. A pessoa pode reembolsar parcela a parcela ou tudo de uma vez: um reembolso pode ser ligado a várias partes ao mesmo tempo.
- Apenas a **parte do casal** entra nos relatórios e no orçamento. As partes das pessoas aparecem na área **"A receber"**.
- Quando o reembolso chega (ex.: Pix do pai no fim do mês), ele é ligado a uma ou várias partes **daquela pessoa** (5.11).
- Se o valor recebido for **menor** que o esperado, o usuário escolhe entre:
  - **manter pendente** a diferença; ou
  - **dar baixa**: a diferença passa a ser despesa do casal, na subcategoria escolhida (auditado).
- Se for **maior**, o excedente fica como crédito da pessoa ou vira receita (escolha do usuário).
- Painel por pessoa: total a receber, itens em aberto, histórico.
- Regra automática sugerida: "Pix recebido de [pai] → sugerir vínculo com itens em aberto do pai".

### 5.13 Investimentos

- Contas `investment`: **uma por caixinha** (decisão de 2026-11-29). Hoje, no Nubank do Davi, a **Turbo** (dinheiro da fatura do mês) e a **comum** (reserva de emergência); depois, a Reserva Itaú da Josy. As caixinhas do Nubank vêm do Open Finance como CDBs (um por aporte), agrupados por caixinha.
- Movimentos: **aporte**, **resgate** (com valor bruto, **IR**, **IOF** e líquido, informados conforme o banco) e **ajuste**.
- **Saldo vem da fonte**: via Open Finance quando disponível; senão, o usuário registra um **snapshot de saldo** (data + valor do app do banco).
- **Rendimento do período** = saldo final − saldo inicial − aportes + resgates brutos. Bate exatamente com o banco, porque usa somente valores reais.
- **Estimativa de referência** (opcional): cálculo teórico (ex.: 120% do CDI até R$ 10 mil, conforme regra da Caixinha Turbo) para comparar com o real. É exibida como estimativa e nunca substitui o valor da fonte.
- Telas: saldo atual, evolução, aportes x resgates, rendimento por mês, IR/IOF pagos.

> Observação (pesquisa de nov/2026): a Caixinha Turbo do Nubank Croma rende 120% do CDI com liquidez imediata **até R$ 10 mil**; não há taxa; o IR segue a tabela regressiva e é descontado no resgate. Confirmar as condições vigentes no app do Nubank.

### 5.14 Reservas e metas

- **Reserva**: nome, descrição, valor-alvo (opcional), data-alvo (opcional), prioridade, `archived_at`.
- Vínculo **reserva ↔ contas de investimento** (integral ou por valor/percentual), **com vigência**. Hoje a reserva de emergência = Caixinha do Davi + Reserva Itaú da noiva. Se um dia unificarem, muda-se o vínculo sem perder o histórico.
- Saldo da reserva = soma dos saldos (ou partes) das contas vinculadas.
- Progresso: % do alvo, evolução mensal e projeção ("no ritmo atual, alvo em X meses").
- Reservas previstas: **Reserva de emergência** (atual) e **Amortização do financiamento** (futura). Outras podem ser criadas a qualquer momento.

### 5.15 Financiamento (Caixa, SAC)

- Cadastro do **contrato**: instituição, valor financiado, data, sistema (SAC), taxa, prazo, saldo devedor inicial.
- **Parcelas**: nº, vencimento, valor total e decomposição (**amortização, juros, seguros, taxas**), status, ligação com a transação de pagamento (boleto) e o comprovante.
- **Amortizações extras**: data, valor, modalidade (reduzir prazo ou parcela) e saldo devedor após.
- Painel: saldo devedor atual, total amortizado, juros pagos, parcelas restantes e projeção.
- A parcela entra no orçamento como **Moradia › Parcela do apartamento** (compromisso com valor `monthly_input`).
- ⚠️ Pendência: verificar se os dados de financiamento da Caixa estão disponíveis via Open Finance/Pluggy. Caso contrário, entrada manual pela tela do contrato.

### 5.16 Painel e relatórios

- **Painel do mês**: renda (dinheiro) e benefícios separados, despesas, saldo do mês, orçamento por categoria, compromissos a vencer, pendências de revisão, valores a receber, reservas.
- **Relatórios**: despesas por categoria/subcategoria (com filtros de pessoa, conta e período), evolução mensal, previsto x realizado, receitas por fonte, quem pagou cada conta da casa, cartões (faturas e parcelas futuras), investimentos, reservas, financiamento.
- **Exportação** CSV dos relatórios (respeitando a privacidade P2).
- Todos os relatórios usam **competência** e **despesa líquida** (após reembolsos).

---

## 6. Integração Open Finance (Meu Pluggy)

### 6.1 Escolha
- **Meu Pluggy**: gratuito para uso pessoal e não comercial, sem prazo de expiração; até **5 conexões ativas do mesmo titular**; dados de saldos, extratos, cartões e investimentos; atualização automática a cada **24 horas**.
- Como o limite é "mesmo titular", **cada usuário cria a sua conta Meu Pluggy** e conecta apenas as próprias contas: Davi com 2 conexões (Nubank, Itaú) e a noiva com 3 (Itaú, Santander, Mercado Pago).
- As credenciais da API de cada usuário (client id/secret) ficam **criptografadas** no banco, e só o back-end as lê.

### 6.2 Fluxo de sincronização
1. Um job diário (ou webhook da Pluggy, se disponível no plano) dispara a sincronização.
2. Para cada usuário e cada conexão: busca contas, saldos, transações (janela móvel, ex.: últimos 30 dias), cartões/faturas e investimentos.
3. **Upsert idempotente** por `(provedor, id_externo)`: transações já importadas não são duplicadas.
4. **Transações pendentes** do banco (ainda não lançadas) são marcadas como tal e substituídas quando confirmadas. Se sumirem, são marcadas como canceladas, não apagadas.
5. Novas transações passam pelas **regras automáticas** e entram na **caixa de entrada**.
6. Casamento automático: transferências internas, pagamentos de fatura, ocorrências de compromissos, lançamentos manuais equivalentes e reembolsos de terceiros (sempre como **sugestão**, exceto se a regra marcar como automática).
7. Cada execução é registrada (**log de sincronização**: início, fim, contagens, erros) e visível no app.

### 6.3 Campos (confirmados na inspeção de 2026-11-23)

> Resultado completo e mapeamento em [casos de uso, fase 2](arquitetura/diagramas/casos-de-uso.md#fase-2--especificação-dos-casos-de-uso) e [04, 16.6](arquitetura/04-banco-de-dados.md#166-mapeamento-pluggy--app-da-inspeção). Destaques: transações pela `GET /v2/transactions` (a antiga responde 410); **no cartão, o sinal vem invertido**; pendentes, parcelas, faturas, categoria do provedor e contraparte do Pix vêm preenchidos.

- Data, valor, tipo (crédito/débito), descrição bruta, categoria sugerida pelo provedor, saldo;
- Pix: dados da contraparte (nome/documento), quando disponíveis;
- Cartão: dados da parcela (ex.: 3/10) e da fatura;
- Status (pendente/lançado).

> A descrição e a categoria do provedor são guardadas como **dados originais imutáveis**. O app nunca as sobrescreve; os ajustes ficam em campos próprios.

### 6.4 Riscos
- Caixinhas do Nubank e investimentos podem não vir pela API. **Plano B**: snapshots de saldo manuais + aportes/resgates lidos do extrato da conta corrente.
- Caju e financiamento da Caixa podem não estar disponíveis. **Plano B**: entrada manual.
- Conexões expiram e precisam de reautorização periódica no banco: o app avisa quando uma conexão estiver com erro.
- **Primeira tarefa técnica da fase 2**: conectar as contas reais e inspecionar os dados recebidos antes de finalizar o mapeamento. Feita com `npm run pluggy:inspect` ([guia](guias/pluggy-inspecao.md)), que gera só um relatório anonimizado.
- **Itens do uso pessoal**: a API não lista os itens (`GET /items` bloqueado) e o conector aparece como "MeuPluggy", sem o banco. Cada pessoa cadastra os `itemId`s e escolhe a instituição. Ao renovar o consentimento (1 ano), o `itemId` pode mudar.

---

## 7. Arquitetura

### 7.1 Stack
| Camada | Tecnologia |
|---|---|
| Front-end | **Angular 22** (TypeScript 6, zoneless, signals, Signal Forms), Tailwind CSS 4 + Angular Aria, mobile-first, responsivo |
| Back-end | **NestJS** (TypeScript), API REST |
| Banco de dados | **Supabase Postgres** |
| Acesso ao banco | **supabase-js** encapsulado em repositórios no Nest, sem ORM; tipos gerados com `supabase gen types` |
| Migrations / seed | **Supabase CLI** (`supabase/migrations`, `supabase/seed.sql`) |
| Arquivos | **Supabase Storage** (bucket privado, acessado só pelo back-end) |
| E-mail | **Resend** (mesmo serviço do `base-saas`) |
| Formatação | **Prettier** (sem ESLint) |
| Testes | **Vitest** (back e front) |
| Segredos | **Secretlint** (detecta chaves, tokens e senhas expostos no código) |
| Git hooks | **Husky** (verificações antes de commit e de push) |
| Hospedagem | **Vercel** (front e back), em `financeiro.familiajd.com.br` |
| Código | **GitHub** (repositório privado) |
| CI/CD | **GitHub Actions** → Vercel e Supabase |
| Idioma do código | **Inglês** em código, banco, rotas e enums. Interface e documentação em português |

> Padrões de organização e código seguem o repositório de referência `base-saas` (ver [referencia-base-saas.md](referencia-base-saas.md)), a serem detalhados na fase de arquitetura.

### 7.2 Estrutura do monorepo (proposta)
```
financeiro/
├─ backend/           # NestJS
├─ frontend/          # Angular
├─ packages/
│  └─ shared/         # contratos compartilhados (modelos, interfaces de DTO, enums)
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/     # todo o schema versionado
│  └─ seed.sql        # categorias iniciais, usuários (sem segredos)
├─ docs/
└─ .github/workflows/ # CI e deploy
```

### 7.3 Implantação
- **Mesmo domínio para front e API**: o projeto Angular na Vercel faz *rewrite* de `/api/*` para o projeto NestJS. Isso evita CORS e permite, no futuro, usar cookies *first-party*.
- NestJS roda como **função serverless** na Vercel. Tem *cold start* (1–2 s na primeira requisição após inatividade), aceitável para dois usuários.
- Segredos (chave secreta do Supabase, pepper de senha, segredo do JWT, chave de criptografia, credenciais Pluggy, chave do Resend) somente em **variáveis de ambiente** da Vercel/GitHub, nunca no repositório.

### 7.4 Jobs agendados
- **Vercel Cron** chama endpoints protegidos do Nest (com segredo):
  - sincronização Open Finance (diária);
  - geração de ocorrências de compromissos do mês;
  - lembretes e avisos (diário).
- Os jobs são idempotentes e registram execução em log.

### 7.5 CI/CD (GitHub Actions)
- **Ambientes**: apenas **local** (Supabase CLI com Docker) e **produção**. Não há staging.
- **Verificações locais (Husky)**:

  | Hook | Verificações |
  |---|---|
  | `pre-commit` | Prettier em modo *check* e Secretlint, nos arquivos *staged* (rápido) |
  | `pre-push` | Testes unitários com Vitest (back e front), Prettier em modo *check* e Secretlint no repositório inteiro |

  Os hooks podem ser contornados (`--no-verify`), por isso o CI repete as mesmas verificações.
- **Em todo PR**: instalar dependências, checagem do Prettier, Secretlint, testes unitários (back e front), build, validação das migrations num Postgres efêmero (`supabase db reset` local) e checagem de que os tipos gerados estão atualizados.
- **No merge para `main`**: `supabase db push` (aplica as migrations em produção) → deploy da API e do front na Vercel.

### 7.6 Backups

**Situação no Supabase (documentação consultada em nov/2026):**
- Backups diários automáticos existem só nos planos **Pro** (7 dias), Team (14) e Enterprise (30). PITR (restaurar a qualquer segundo) é um add-on pago a partir de ~US$ 100/mês.
- No **plano gratuito**, a própria Supabase recomenda exportar os dados regularmente com `supabase db dump` e guardar fora da Supabase.
- Os backups do banco **não incluem os arquivos do Storage** (só os metadados). Os comprovantes precisam de cópia própria.
- Excluir o projeto apaga todos os dados e backups, sem volta.

**Plano (detalhado em [arquitetura 04, seção 13](arquitetura/04-banco-de-dados.md#13-backup-e-restauração)):**
- **GitHub Action agendada (diária)** que:
  1. gera o dump do banco de produção com `supabase db dump` (schema, dados e roles, em arquivos separados);
  2. copia os arquivos do bucket de comprovantes;
  3. compacta e **criptografa** tudo com uma chave guardada em *secret* do GitHub;
  4. guarda o resultado num destino privado fora da Supabase. Opções: artefato do GitHub Actions (retenção máx. de 90 dias) ou repositório privado dedicado a backups.
- **Retenção sugerida**: diários dos últimos 30 dias + um por mês, mantido indefinidamente.
- **Teste de restauração** periódico: restaurar o último backup no Supabase local e conferir contagens e saldos.
- **Runbook** documentado em `docs/` com o passo a passo de backup e restauração.
- Se o volume de dados ou a criticidade crescerem, reavaliar o plano Pro (backups gerenciados).

---

## 8. Modelo de dados (visão lógica)

Convenções:
- Nomes **em inglês**, `snake_case`, **tabelas no plural** (padrão do `base-saas`).
- PK `id uuid` em todas as tabelas, gerado na aplicação (**UUID v7**).
- **Auditoria em todas as tabelas**: `created_at`, `created_by`, `updated_at`, `updated_by` (FK para `users`), preenchidos pelo back-end. Detalhes e exceções em [arquitetura 04](arquitetura/04-banco-de-dados.md).
- Registros com histórico usam `archived_at timestamptz null` (sem `DELETE` físico). Unicidade de nomes vale só entre registros ativos (índice único parcial).
- Valores monetários: `bigint` em **centavos** (colunas com sufixo `_cents`). Datas de negócio: `date`. Fuso: `America/Sao_Paulo`.
- Mês de competência: `date` no primeiro dia do mês (coluna `reference_month`).
- **RLS ativado em todas as tabelas, sem políticas**, e sem `grant` para `anon`/`authenticated`: bloqueia o acesso pela API pública do Supabase. Só o back-end, com a chave secreta, acessa.

### 8.1 Tabelas principais

> As colunas de auditoria (`created_at`, `created_by`, `updated_at`, `updated_by`) estão omitidas abaixo, mas existem em todas as tabelas.

| Tabela | Campos principais |
|---|---|
| `users` | name, email, hashed_password, archived_at |
| `refresh_tokens` | user_id, hashed_token, expires_at, revoked_at |
| `password_reset_tokens` | user_id, hashed_token, expires_at, used_at |
| `institutions` | name, provider_code, archived_at |
| `accounts` | owner_id → users, institution_id, type, nickname, opening_balance_cents, opening_balance_date, source, connection_id, external_id, archived_at |
| `open_finance_connections` | user_id, provider ('pluggy'), external_item_id, status, last_synced_at, error |
| `provider_credentials` | user_id, provider, client_id, encrypted_client_secret |
| `sync_runs` | started_at, finished_at, status, counts (jsonb), error |
| `categories` | kind ('expense'/'income'), name, sort_order, archived_at · `UNIQUE(kind, lower(name))` |
| `subcategories` | category_id, name, is_private, is_essential, sort_order, archived_at · `UNIQUE(category_id, lower(name))` entre ativas |
| `transactions` | account_id, transaction_date, reference_month, amount_cents, type, original_description, description, counterparty (jsonb), source, external_id, bank_status ('pending'/'posted'/'canceled'), review_status, transfer_id, card_bill_id, installment_purchase_id, installment_number, archived_at · `UNIQUE(source, external_id)` |
| `transaction_items` | transaction_id, subcategory_id, amount_cents, notes |
| `split_shares` | transaction_item_id, person_id, expected_amount_cents · `UNIQUE(transaction_item_id, person_id)` |
| `refund_links` | refund_transaction_id, kind (share/item/credit/income), split_share_id, transaction_item_id, person_id (crédito), income_subcategory_id (excedente como receita), amount_cents |
| `refund_dismissals` | user_id, refund_transaction_id, target_key (sugestões de vínculo ignoradas) |
| `refund_write_offs` | split_share_id, amount_cents, subcategory_id, reference_month, reason, archived_at |
| `attachments` | transaction_id (ou outra entidade), storage_path, file_name, mime_type, size_bytes |
| `card_bills` | account_id, reference_month, closing_date, due_date, total_cents, status |
| `installment_purchases` | account_id, description, total_cents, installment_count, purchase_date |
| `people` | name, pix_key/document (opcional, para regras), archived_at |
| `rules` | name, priority, conditions (jsonb), actions (jsonb), is_active, archived_at |
| `commitments` | name, kind, subcategory_id, recurrence, due_day, amount_type, payer_id, default_account_id, payment_method, is_essential, reminder_days_before, archived_at |
| `commitment_amounts` | commitment_id, amount_cents, valid_from |
| `commitment_occurrences` | commitment_id, reference_month, due_date, expected_amount_cents, status, transaction_id |
| `occurrence_dismissals` | user_id, occurrence_id, transaction_id (sugestões de vínculo ignoradas) |
| `budget_lines` | category_id, amount_cents, emergency_amount_cents, valid_from |
| `budget_months` | reference_month, mode ('normal'/'emergency') |
| `budget_month_overrides` | reference_month, category_id, amount_cents, emergency_amount_cents |
| `allowances` | user_id, kind ('basic'/'extra'), amount_cents, valid_from |
| `allowance_allocations` | user_id, reference_month, amount_cents, reserve_id, transaction_id |
| `balance_snapshots` | account_id, snapshot_date, balance_cents, source |
| `investment_movements` | account_id, transaction_id, type ('deposit'/'withdrawal'/'adjustment'), movement_date, gross_amount_cents, income_tax_cents, iof_cents, net_amount_cents |
| `reserves` | name, description, target_amount_cents, target_date, priority, archived_at |
| `reserve_accounts` | reserve_id, account_id, mode ('full'/'percentage'/'fixed_amount'), parameter, valid_from, valid_until |
| `financings` | account_id, contract_number, financed_amount_cents, contract_date, system ('SAC'), annual_rate, term_months, opening_balance_cents |
| `financing_installments` | financing_id, number, due_date, principal_cents, interest_cents, insurance_cents, fees_cents, total_cents, status, transaction_id |
| `financing_prepayments` | financing_id, prepayment_date, amount_cents, mode, balance_after_cents, transaction_id |
| `notifications` | user_id, type, reference_key, title, body, link, read_at, resolved_at, emailed_at |
| `notification_preferences` | user_id, type, email |
| `audit_logs` | table_name, record_id, operation, user_id, occurred_at, old_data (jsonb), new_data (jsonb) |
| `login_attempts` | email, ip, succeeded, user_id, attempted_at (limite de tentativas e histórico de acessos; sem colunas de auditoria) |

### 8.2 Auditoria detalhada
- *Trigger* genérico em todas as tabelas de negócio grava em `audit_logs` o estado anterior e posterior a cada INSERT/UPDATE/DELETE. Colunas sensíveis (`hashed_password`, `encrypted_client_secret`) ficam fora do log, e as tabelas de tokens não são registradas ([arquitetura 04, seção 6](arquitetura/04-banco-de-dados.md#6-auditoria)).
- O `user_id` do log vem de `updated_by`/`created_by` do próprio registro (preenchido pelo back-end).
- Ao exibir o log, o back-end aplica a regra de privacidade P2.
- O log de auditoria é **somente inserção** (sem UPDATE/DELETE).

---

## 9. Segurança

- Senhas com bcrypt + pepper, tokens guardados só como hash, rotação de refresh token, limitação de tentativas e sessões revogáveis (seção 4).
- **Nenhuma chave do Supabase no front-end.** O navegador fala apenas com a API Nest.
- RLS ativado sem políticas em todas as tabelas; bucket de Storage privado.
- Segredos sensíveis de terceiros (credenciais Pluggy) **criptografados na aplicação** (AES-256-GCM) com chave em variável de ambiente.
- HTTPS obrigatório, HSTS, CSP restritiva, cabeçalhos de segurança (Helmet). Proteção CSRF nas rotas que usam o cookie do refresh token (`SameSite=Strict` + cabeçalho próprio).
- Validação de entrada em todos os endpoints (DTOs com class-validator).
- Upload de anexos: limite de tamanho e tipos permitidos (PDF, JPG, PNG, HEIC); URLs de download assinadas e de curta duração.
- Endpoints de cron protegidos por segredo.
- Dependências verificadas no CI (audit/Dependabot).
- Regras de autorização no back-end: privacidade P2 aplicada em **todas** as respostas (listas, detalhes, buscas, exportações, auditoria).

---

## 10. Requisitos não funcionais

- **Mobile-first**: todas as telas utilizáveis em celular, com lançamento rápido em poucos toques.
- Idioma: português (Brasil); moeda BRL; formatos de data e número brasileiros.
- Desempenho: telas principais em < 2 s (desconsiderando o *cold start*).
- Testes: unitários para regras de negócio (reembolsos, orçamento, competência, rendimento, privacidade) e testes de integração para os repositórios.
- Observabilidade: logs estruturados da API e das execuções de sync e jobs.

---

## 11. Telas (visão inicial)

1. Login e redefinição de senha
2. Painel do mês
3. Caixa de entrada (revisão)
4. Transações (lista com filtros, detalhe, lançamento manual, divisão em itens, anexos)
5. Contas (lista, detalhe, saldos, conexões Open Finance)
6. Cartões (faturas, parcelas futuras)
7. Contas da casa / compromissos (calendário do mês, status, quem pagou)
8. Orçamento (mês, modo Normal/Emergência)
9. Mesada (saldo do mês, acumulado, destinação)
10. A receber (por pessoa)
11. Investimentos
12. Reservas
13. Financiamento
14. Relatórios
15. Configurações: categorias, regras, pessoas, mesadas, usuários, sessões, notificações, logs de sync e auditoria

---

## 12. Roadmap

| Fase | Entregas |
|---|---|
| **0 — Fundação** | Monorepo, Angular + Nest, Supabase CLI, primeiras migrations (usuários, tokens, auditoria), CI/CD, deploy na Vercel, autenticação (login, refresh, redefinição de senha por e-mail), backup automatizado |
| **1 — Núcleo** | Contas, categorias, transações manuais com itens, transferências, anexos, privacidade da mesada, painel simples |
| **2 — Open Finance** | Meu Pluggy (inspeção dos dados reais primeiro), sync diário, caixa de entrada, regras automáticas, cartões/faturas/parcelas |
| **3 — Planejamento** | Compromissos e ocorrências, lembretes, orçamento com vigência, modo Emergência, mesada básica/extra, previsto x realizado ([casos de uso](arquitetura/diagramas/casos-de-uso.md#fase-3--especificação-dos-casos-de-uso), [modelo](arquitetura/04-banco-de-dados.md#17-fase-3-planejamento)) |
| **4 — Terceiros e benefícios** | Pessoas, reembolsos/baixas, área "A receber", Caju ([casos de uso](arquitetura/diagramas/casos-de-uso.md#fase-4--especificação-dos-casos-de-uso), [modelo](arquitetura/04-banco-de-dados.md#18-fase-4-terceiros-e-benefícios)) |
| **5 — Patrimônio** | Investimentos (snapshots, movimentos, rendimento), reservas (com a destinação da sobra da mesada), financiamento |
| **6 — Relatórios e refinamentos** | Relatórios completos, exportação, avisos por e-mail completos, PWA |
| **7 — Segurança reforçada** | 2FA (TOTP) com códigos de recuperação |

---

## 13. Pendências e decisões

### 13.1 Em aberto (dependem de testes técnicos)

| # | Pendência | Proposta atual |
|---|---|---|
| 1 | Caixinhas Nubank / reserva Itaú vêm pela API do Meu Pluggy? | **Resolvido (2026-11-23):** as caixinhas do Nubank vêm em `/investments` como CDB; aplicações e resgates aparecem no extrato. A separar as caixinhas pelo nome do CDB: conferir no PR 2 da fase 5. Reserva Itaú: quando a Josy conectar (fica por último, 2026-11-29) |
| 2 | Caju está disponível via Open Finance? | Provavelmente não; lançamento manual ou importação de extrato |
| 3 | Financiamento da Caixa via Open Finance? | **Decidido (2026-11-29):** entrada manual pelo contrato, parcelas do boleto e amortizações extras (fase 5) |
| 4 | Webhooks Pluggy no plano gratuito | Os docs dizem que os itens do Meu Pluggy recebem webhooks; o cron diário fica como garantia e o webhook entra se funcionar no teste |

### 13.2 Decididas (2026-11-16)

| Tema | Decisão |
|---|---|
| Competência de compras parceladas | Cada parcela conta no mês da sua fatura |
| Privacidade da mesada | O outro vê **apenas o total gasto no mês** (seção 5.9) |
| Canal externo de notificações | **E-mail** (Resend) |
| Ambientes | **Local + produção** |
| Domínio | **`familiajd.com.br`** (Registro.br, DNS do próprio Registro.br). O app usa o subdomínio `financeiro.`; o domínio raiz fica livre para outros usos (ex.: e-mails da família) |
| Subcategorias de Alimentação | Mercado, Restaurante e Delivery (sem "Alimentação menos Caju") |
| Idioma do código e do banco | **Inglês** |
| Autenticação | Como no `base-saas`: e-mail + senha, JWT + refresh token rotativo. **2FA fica para depois** (fase 7) |
| Senhas | **bcrypt + pepper** |
| Quem altera transações (2026-11-22) | Em conta com dono, só o dono; em conta do casal, os dois; transferências, qualquer um. Ver é sempre dos dois, com a privacidade P2 ([casos de uso, G1](arquitetura/diagramas/casos-de-uso.md#regras-gerais-da-fase-1)) |
| Anexos (2026-11-22) | Até **4 MB** por arquivo, enviados pela API (limite de corpo das funções da Vercel); fotos reduzidas no front |
| Backups | Releases de um repositório privado `financeiro-backups`, criptografadas com `age`; diários por 30 dias + mensais para sempre; teste de restauração automático mensal |
| E-mail em produção | **Resend**, com o domínio verificado `financeiro.familiajd.com.br` (remetente `nao-responda@financeiro.familiajd.com.br`). O Mailgun (sandbox) segue no código como alternativa |
| Transporte dos tokens | Access token só na memória do front; refresh token em cookie `HttpOnly` + `SameSite=Strict` |
| Lint | **Sem ESLint**; só Prettier |
| Verificações antes de commit e push | **Husky** com Prettier (*check*), Secretlint e Vitest (back e front) |

---

## 14. Referências

- Meu Pluggy — https://www.pluggy.ai/meu-pluggy
- Caixinhas do Nubank — https://nubank.com.br/nu/caixinhas
- Lançamento do Nubank Croma (Alta Renda Blog, jul/2026) — https://altarendablog.com.br/2026/07/28/nubank-lanca-croma-novo-segmento-tem-cartao-platinum-cashback-pontos-caixinha-a-120-do-cdi-e-beneficios-exclusivos/
- Supabase CLI — migrations e geração de tipos — https://supabase.com/docs/guides/cli
