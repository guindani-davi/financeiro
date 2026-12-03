# Especificação — Controle Financeiro do Casal

> Versão 0.9 — 2026-12-01 · Status: **vigente; fases 0 a 6 em produção, tudo lançado à mão**
>
> - 0.2: rateio de um gasto entre várias pessoas (seção 5.12).
> - 0.3: decisões da revisão: privacidade da mesada só pelo total mensal, e-mail como canal externo, ambientes local + produção, backups, domínio da Vercel, código e banco em inglês, autenticação no modelo do `base-saas` (2FA adiado), bcrypt + pepper, sem ESLint.
>
> - 0.4 (2026-11-26, início da fase 3): orçamento só por categoria, com valor em emergência por linha; sobra da mesada não desconta estouro; os dois alteram as mesadas; vínculo de pagamento com compromisso por sugestão; destinar sobra da mesada passa para a fase 5.
> - 0.5 (2026-11-27, início da fase 4): Caju manual com lançamento rápido; rateio de compra parcelada vale para todas as parcelas; excedente de reembolso escolhido na hora (crédito da pessoa ou receita); estorno sem pessoa abate o gasto no mês dele.
> - 0.6 (2026-11-29, início da fase 5): uma conta de investimento por caixinha (a Turbo é o dinheiro da fatura; a comum, a reserva de emergência); caixinhas novas aparecem para vincular; a conexão da Josy no Pluggy (Reserva Itaú) fica por último; financiamento da Caixa ativo, lançado à mão; sobra da mesada destinada a uma reserva ligada a um aporte real.
> - 0.7 (2026-11-30, a virada para o manual): **a integração com o Pluggy/Open Finance foi abandonada** (seção 6). Tudo é lançado à mão. Os poucos lançamentos importados são arquivados e as contas viram manuais. Saem a caixa "A revisar", as regras automáticas (sem substituto) e as sugestões que dependiam dos dados do banco. Cartões ganham dia de fechamento e de vencimento, com a fatura calculada pelo app e a compra parcelada no lançamento. A sugestão "isto paga a conta da casa?" passa para o formulário. Investimentos só com retrato de saldo e movimentos manuais.
> - 0.8 (2026-12-01, pente fino): produção zerada para o estado de instalação (as contas são criadas de novo à mão); saem o CPF/CNPJ das pessoas, a descrição original das transações, a tela "Minhas sessões" (nunca construída) e a estimativa pelo CDI dos investimentos; o pagamento da fatura é uma transferência comum para o cartão.
> - 0.9 (2026-12-01, interface): a interface passa a usar o DaisyUI; cada um escolhe o tema em Configurações › Aparência (automático, seguindo o claro/escuro do sistema, ou fixo), entre todos os temas do pacote. Sai a paleta verde própria.
>
> Decisões ainda em aberto aparecem como **⚠️ Pendência** ao longo do texto e estão reunidas na [seção 13](#13-pendências-e-decisões).

---

## 1. Visão geral

Aplicação web para o casal (Davi e a noiva) controlar entradas, despesas, cartões, benefícios, investimentos, reservas e o financiamento do apartamento. Tudo é lançado à mão, com um lançamento rápido no celular para o dia a dia.

### 1.1 Objetivos
- Registrar **todas** as entradas e saídas do casal, com o mínimo de digitação (lançamento rápido, subcategorias mais usadas primeiro).
- Mostrar, para cada mês, o **previsto x realizado** por categoria e o orçamento.
- Controlar **contas da casa** com vencimento, quem pagou e comprovante.
- Controlar **reembolsos de terceiros** (ex.: gastos do pai do Davi).
- Acompanhar **investimentos e reservas** com valores exatos, conferidos com o app do banco.
- Acompanhar o **financiamento** do apartamento (SAC, Caixa) e as amortizações.

### 1.2 Fora de escopo (por enquanto)
- Uso por outras pessoas ou casais (o app é exclusivo dos dois).
- Execução de pagamentos ou transferências pelo app (o app só registra).
- Declaração de imposto de renda.
- Importação automática dos bancos (Open Finance): abandonada em 2026-11-30 (seção 6).

---

## 2. Princípios

| # | Princípio | Consequência no sistema |
|---|---|---|
| P1 | **O dinheiro é do casal** | Todo lançamento é visível para os dois usuários. |
| P2 | **Privacidade da mesada** | Dos gastos em subcategorias privadas, o outro usuário vê **apenas o total gasto no mês**. Nada de lançamentos, datas, descrições, estabelecimentos, subcategorias, notas ou anexos. A privacidade vale dentro do app (não há criptografia por usuário). |
| P3 | **Histórico é sagrado** | Nada que tenha histórico é apagado: é **arquivado**. Valores que mudam com o tempo têm **vigência**. |
| P4 | **Flexibilidade** | Contas, categorias, mesadas, orçamentos, reservas e compromissos podem ser criados, alterados e arquivados pelo app, sem mexer em código. |
| P5 | **Auditoria total** | Toda tabela registra quem criou e quem alterou, e quando. Toda alteração fica num log. |
| P6 | **Exatidão** | Valores monetários são armazenados como **inteiros em centavos**. Saldos de investimento são o **retrato informado** (lido no app do banco), não estimativa. |
| P7 | **Segurança máxima** | O app está exposto na internet: autenticação forte, nenhum acesso direto ao banco de dados pelo navegador, segredos só em variáveis de ambiente. 2FA entra numa fase posterior. |

---

## 3. Glossário

| Termo | Significado |
|---|---|
| **Usuário** | Davi ou a noiva. Cada um tem login próprio. |
| **Instituição** | Banco ou emissor: Nubank, Itaú, Santander, Mercado Pago, Caju, Caixa. |
| **Conta** | Onde o dinheiro está ou por onde passa. Tem um **dono** (usuário) e um **tipo** (corrente, cartão de crédito, investimento, benefício ou financiamento). |
| **Transação** | Um movimento numa conta, lançado à mão. |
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
- Registro de logins (sucesso e falha) na tabela `login_attempts`, que também serve ao limite de tentativas.
- **Transporte**: access token no header `Authorization`, guardado só na memória do front. Refresh token em **cookie `HttpOnly`/`Secure`/`SameSite=Strict`**, com proteção CSRF por cabeçalho próprio ([arquitetura 02, seção 8](arquitetura/02-backend.md#8-autenticação-e-contexto-da-requisição)).
- **Fase posterior**: 2FA por TOTP com códigos de recuperação.

---

## 5. Requisitos funcionais

### 5.1 Instituições e contas

- Cadastro de **instituições** e **contas**. Cada conta tem: dono, instituição, tipo, apelido, moeda (BRL), saldo inicial com data e `archived_at`. Contas `credit_card` têm também o **dia de fechamento** e o **dia de vencimento** da fatura (5.5).
- Tipos de conta: `checking`, `credit_card`, `investment`, `benefit`, `financing`.
- Contas arquivadas somem dos formulários, mas continuam em relatórios e históricos.

**Contas previstas (criadas à mão pelo casal):**

| Dono | Instituição | Conta | Tipo |
|---|---|---|---|
| Davi | Nubank | Conta Nubank | `checking` |
| Davi | Nubank | Cartão Nubank | `credit_card` |
| Davi | Nubank | Caixinha Turbo (dinheiro da fatura) | `investment` |
| Davi | Nubank | Caixinha comum (reserva de emergência) | `investment` |
| Davi | Itaú | Conta Itaú | `checking` |
| Davi | Itaú | Cartão Itaú (em descontinuação) | `credit_card` |
| Josy | Itaú | Conta Itaú | `checking` |
| Josy | Itaú | Reserva Itaú | `investment` |
| Josy | Santander | Cartão Santander | `credit_card` |
| Josy | Mercado Pago | Cartão Mercado Pago | `credit_card` |
| Josy | Caju | Caju (VA/VR) | `benefit` |
| Casal | Caixa | Financiamento do apartamento | `financing` |

Todas as contas são manuais. Não há carga inicial de contas: a produção foi zerada em 2026-12-01 ([arquitetura 04, seção 21.5](arquitetura/04-banco-de-dados.md#215-reset-da-produção-2026-12-01)), e o casal cria cada conta à mão, com o saldo inicial e a data conferidos no app do banco. Só as instituições vêm prontas.

> A noiva pretende unificar tudo no Itaú em 2027: basta arquivar as contas antigas e criar as novas.

### 5.2 Categorias e subcategorias

- **Dois níveis**: Categoria → Subcategoria. Nos seletores, cada categoria é um grupo e as linhas mostram só a subcategoria; nas listas e relatórios aparece como "Categoria › Subcategoria".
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
| Salário | Salário Davi, Salário Josy |
| Serviços | Aulas particulares, Manutenção de computadores |
| Vendas | Venda de VA (pai) |
| Benefícios | Caju |
| Outras receitas | Cashback, Rendimentos, Outros |

> Reembolsos e estornos **não** são receita (ver 5.11).

### 5.3 Transações

Cada transação tem:
- conta, data da transação, **data de competência**, valor em centavos (com sinal: positivo = entrada na conta, negativo = saída);
- descrição;
- **tipo**:

| Tipo | Exemplo | Entra em receita/despesa? |
|---|---|---|
| `expense` | Compra no mercado | Sim (despesa) |
| `income` | Salário, aulas, cashback | Sim (receita) |
| `transfer` | Pix do Davi para a noiva; conta corrente → cartão (pagamento da fatura) | **Não** (no cartão, a despesa está nas compras) |
| `investment_deposit` / `investment_withdrawal` | Conta → caixinha e vice-versa (aporte e resgate) | **Não** (movimento de investimento) |
| `refund` | Estorno de marketplace; Pix do pai | **Não**; abate a despesa original (5.11) |
| `adjustment` | Correção de saldo | Não |

> `card_bill_payment` existe no enum só por legado (fase 2): nenhum lançamento usa esse tipo, e o banco o recusa desde 2026-12-01.

- **Itens**: uma transação de despesa ou receita é dividida em **1..N itens**, cada um com subcategoria, valor e notas. A parte de um item que será paga por terceiros é definida pelo **rateio** (5.12), sem precisar dividir o item. A soma dos itens deve ser igual ao valor da transação.
- **Pagador**: é o dono da conta. Para contas da casa, "quem pagou" = dono da conta de onde saiu o dinheiro.
- **Anexos**: comprovantes (PDF ou imagem) ligados à transação, guardados no Supabase Storage (bucket privado).
- **Transferências** ligam as duas pontas (saída numa conta, entrada na outra) por um `transfer_id`. São lançadas de uma vez, no fluxo de transferência, que cria as duas pontas. O pagamento da fatura é uma transferência para o cartão, lançada por esse fluxo. O aporte e o resgate de uma caixinha são lançados só em Patrimônio › Investimentos (5.13), e a amortização extra, só em Patrimônio › Financiamento (5.15).
- **Lançamento manual** de qualquer tipo. É a única forma de entrada de dados. Há o formulário completo e o **lançamento rápido** (valor, subcategoria e conta, com as subcategorias mais usadas primeiro), com atalho no menu.

### 5.4 Caixa de entrada e regras automáticas (removidas)

- Saíram na virada para o manual (2026-11-30). Sem importação, não há o que revisar: o lançamento já nasce classificado por quem o fez.
- As **regras automáticas** saem **sem substituto**. O lançamento rápido já ordena as subcategorias mais usadas.

### 5.5 Cartões de crédito, faturas e parcelamentos

- Cada conta `credit_card` tem **dia de fechamento** e **dia de vencimento**. Guia de uso: [cartões](guias/cartoes.md).
- As compras no cartão são despesas **na conta do cartão**.
- **Fatura calculada pelo app**: não há cadastro de fatura. Para cada mês, o app soma as compras que caem naquela fatura (pela data da compra e o dia de fechamento), os pagamentos feitos ao cartão e mostra o saldo, com o vencimento no dia de vencimento.
- **Competência**: uma compra conta no mês da **fatura em que cai**. Ex.: fechamento no dia 5; uma compra em 10/nov cai na fatura que fecha em 05/dez e conta em dez/2026.
- **Compra parcelada**: no formulário há a opção **"em N vezes"**. Ela cria N lançamentos, um por fatura, com "parcela 3/10" e a data da compra. Os itens e o rateio valem para todas as parcelas. A tela do cartão mostra as **parcelas futuras** e o **limite comprometido**.
- O **pagamento da fatura** é lançado como transferência (tipo `transfer`) da conta corrente para o cartão; não conta como despesa.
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

**Ocorrências**: o sistema gera a ocorrência de cada mês com o valor previsto e o status (`expected`, `settled`, `skipped`; "atrasada" é calculada: prevista com vencimento passado). Ao salvar uma despesa cuja subcategoria é a de uma conta da casa ainda prevista no mês, o formulário pergunta **"Isto paga [conta] de [mês]?"** e, se o usuário confirmar, liga o lançamento à ocorrência. A ligação também pode ser feita pela tela da ocorrência. Uma ocorrência paga mostra quem pagou, de qual conta e o comprovante.

### 5.7 Lembretes e avisos

- Lembrete **X dias antes** do vencimento de cada ocorrência de despesa ainda não paga.
- Aviso de **ocorrência atrasada** (passou do vencimento sem transação ligada).
- Aviso de **fatura de cartão** perto do vencimento (sobre a fatura calculada, 5.5).
- Aviso de **saldo da caixinha a registrar**: no último dia do mês, para cada caixinha sem retrato de saldo naquele mês (5.13).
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
  - Na lista de transações do outro usuário, transações cujos itens são **todos** privados **não aparecem**.
  - Numa transação mista (ex.: mercado com uma parte de mesada), o outro usuário vê só a parte não privada. O valor da transação aparece reduzido, sem indicar que existe uma parte privada.
  - Saldos de conta, totais e relatórios continuam corretos. A mesada entra neles somada como uma linha única por usuário e mês ("Mesada — Davi").
  - A regra vale também para buscas, exportações, notificações e o log de auditoria.
  - O objetivo é só a transparência de que cada um está dentro da sua mesada.
- **Valores**: os dois definem e alteram as mesadas de qualquer um (decisão do casal, auditada).
- **Saldo acumulado**: o app calcula, por usuário, quanto da mesada sobrou em cada mês e o **acumulado**. O mês que estoura tem sobra zero: o estouro não desconta do acumulado (decidido em 2026-11-26).
- **Destinar sobra**: o usuário registra que parte do acumulado foi destinada a uma reserva, ligando-a a um aporte real numa caixinha da reserva; o valor sai do acumulado.
- Por padrão, o que o dono da conta classificar como mesada é privado. Quem é dono do item privado é o **dono da conta** da transação.

### 5.10 Benefícios (Caju)

- O Caju é uma conta do tipo `benefit`, de **propriedade da noiva**.
- O crédito mensal entra como **Receita › Benefícios › Caju**, que é exibida **separada da renda em dinheiro**. No painel: "Renda: R$ 10.000 · Benefícios: R$ 2.000".
- Os gastos no Caju são despesas comuns (ex.: Alimentação › Mercado) na conta Caju.
- Relatórios de categoria mostram a **composição por tipo de conta**: "Alimentação: R$ 2.300 = Caju R$ 2.000 + bolso R$ 300".
- O orçamento pode ser analisado sobre o **total** ou sobre o **valor do bolso**.
- **Manual**, com lançamento rápido no celular (decidido em 2026-11-27), como todas as contas.

### 5.11 Reembolsos, estornos e cashback

- **Estorno/reembolso**: é do tipo `refund`. Quando vem de uma pessoa (pai, mãe, amigos), é ligado às **partes do rateio** daquela pessoa (5.12). Quando não há pessoa (ex.: estorno de marketplace), é ligado **diretamente a um ou mais itens de despesa**. Em ambos os casos, informa-se o valor atribuído a cada vínculo.
- Relatórios mostram a despesa **líquida** (despesa − reembolsos ligados). Um reembolso nunca infla a renda.
- Um reembolso pode cobrir **vários** gastos e um gasto pode receber **vários** reembolsos parciais.
- O vínculo é feito à mão, na tela do reembolso, que lista as partes em aberto da pessoa ou as compras candidatas (sem estorno pela pessoa). Não há sugestão automática.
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
- **Compras parceladas**: o rateio definido na compra parcelada (5.5) é aplicado a **cada parcela** criada junto com ela, com o mesmo critério e a mesma regra de arredondamento. A pessoa pode reembolsar parcela a parcela ou tudo de uma vez: um reembolso pode ser ligado a várias partes ao mesmo tempo.
- Apenas a **parte do casal** entra nos relatórios e no orçamento. As partes das pessoas aparecem na área **"A receber"**.
- Quando o reembolso chega (ex.: Pix do pai no fim do mês), ele é ligado a uma ou várias partes **daquela pessoa** (5.11).
- Se o valor recebido for **menor** que o esperado, o usuário escolhe entre:
  - **manter pendente** a diferença; ou
  - **dar baixa**: a diferença passa a ser despesa do casal, na subcategoria escolhida (auditado).
- Se for **maior**, o excedente fica como crédito da pessoa ou vira receita (escolha do usuário).
- Painel por pessoa: total a receber, itens em aberto, histórico.

### 5.13 Investimentos

- Contas `investment`: **uma por caixinha** (decisão de 2026-11-29). Previstas: no Nubank do Davi, a **Turbo** (dinheiro da fatura do mês) e a **comum** (reserva de emergência); depois, a Reserva Itaú da Josy, quando ela quiser. Tudo manual, criado à mão.
- Movimentos manuais: **aporte**, **resgate** (com valor bruto, **IR**, **IOF** e líquido, copiados do app do banco) e **ajuste**. Aporte e resgate são lançados só na tela da caixinha (Patrimônio › Investimentos), que grava a transferência entre a conta corrente e a caixinha; a caixinha não aceita transferência comum.
- **Retrato de saldo**: o usuário registra a data e o valor que o app do banco mostra. O saldo da conta é o último retrato mais os movimentos lançados depois dele. Guia de uso: [investimentos](guias/investimentos.md).
- **Rendimento do período** = saldo final − saldo inicial − aportes + resgates brutos. Bate com o banco, porque usa só valores informados a partir dele.
- Telas: saldo atual, evolução, aportes x resgates, rendimento por mês, IR/IOF pagos.

> Observação (pesquisa de nov/2026): a Caixinha Turbo do Nubank Croma rende 120% do CDI com liquidez imediata **até R$ 10 mil**; não há taxa; o IR segue a tabela regressiva e é descontado no resgate. Confirmar as condições vigentes no app do Nubank.

### 5.14 Reservas e metas

- **Reserva**: nome, descrição, valor-alvo (opcional), data-alvo (opcional), prioridade, `archived_at`.
- Vínculo **reserva ↔ contas de investimento** (integral ou por valor/percentual), **com vigência**. Plano: a reserva de emergência = Caixinha comum do Davi e, depois, a Reserva Itaú da Josy. Se um dia unificarem, muda-se o vínculo sem perder o histórico.
- Saldo da reserva = soma dos saldos (ou partes) das contas vinculadas.
- Progresso: % do alvo, evolução mensal e projeção ("no ritmo dos últimos 6 meses, alvo em X meses"). Guia de uso: [reservas](guias/reservas.md).
- Reservas previstas (criadas à mão pelo casal): **Reserva de emergência** e **Amortização do financiamento**. Outras podem ser criadas a qualquer momento.

### 5.15 Financiamento (Caixa, SAC)

- Cadastro do **contrato**: instituição, valor financiado, data, sistema (SAC), taxa, prazo, saldo devedor inicial.
- **Parcelas**: nº, vencimento, valor total e decomposição (**amortização, juros, seguros, taxas**), status, ligação com a transação de pagamento (boleto) e o comprovante.
- **Amortizações extras**: data, valor, modalidade (reduzir prazo ou parcela) e saldo devedor após.
- Painel: saldo devedor atual, total amortizado, juros pagos, parcelas restantes e projeção.
- A parcela entra no orçamento como **Moradia › Parcela do apartamento** (compromisso com valor `monthly_input`).
- Tudo é lançado à mão pela tela do contrato (decidido em 2026-11-29): contrato, parcelas do boleto e amortizações extras. Guia de uso: [financiamento](guias/financiamento.md).

### 5.16 Painel e relatórios

- **Painel do mês**: renda (dinheiro) e benefícios separados, despesas, saldo do mês, orçamento por categoria, compromissos a vencer, faturas de cartão em aberto, valores a receber, reservas.
- **Relatórios** (tela Relatórios, decisão de 2026-11-30): despesas por categoria/subcategoria, evolução mensal e receitas por fonte, com filtros de pessoa, conta e período. Previsto × realizado, cartões (faturas e parcelas futuras), investimentos, reservas e financiamento ficam nas telas próprias. Guia de uso: [relatórios](guias/relatorios.md).
- **Exportação** CSV dos lançamentos, com os filtros da lista (respeitando a privacidade P2). Decisão de 2026-11-30: os relatórios ficam só na tela.
- Todos os relatórios usam **competência** e **despesa líquida** (após reembolsos).

---

## 6. Integração Open Finance (abandonada em 2026-11-30)

> Nota histórica. A fase 2 conectou as contas pelo **Meu Pluggy** (uso pessoal gratuito), com sincronização diária, caixa "A revisar", regras automáticas, casamentos e faturas importadas. Em 2026-11-30 o casal decidiu **abandonar a integração e lançar tudo à mão**.

**Por quê:**

- Os dados importados exigiam revisão de qualquer jeito: cada lançamento passava pela caixa "A revisar" para ganhar subcategoria, itens e rateio. A importação economizava pouca digitação.
- O uso pessoal tinha limites que pesavam: itens cadastrados à mão (a API não lista os itens), consentimento a renovar todo ano, conexão por titular (a Josy precisaria da própria conta), caixinhas vindas como um CDB por aporte.
- A integração trazia muita complexidade para dois usuários: credenciais cifradas, cron de sincronização, idempotência, lançamentos pendentes e cancelados, sinal invertido no cartão, casamento de manuais com importados.

**O que foi feito com o que existia:**

- Os lançamentos importados (120) foram **arquivados** e as contas ligadas viraram **manuais**. Depois, em 2026-12-01, a produção foi zerada para o estado de instalação, e as contas são criadas de novo à mão ([arquitetura 04, seção 21.5](arquitetura/04-banco-de-dados.md#215-reset-da-produção-2026-12-01)).
- Saíram as credenciais, as conexões, o log de sincronização, as regras, os casamentos, a caixa "A revisar" e as sugestões que dependiam dos dados do banco. Detalhes do banco em [arquitetura 04, seção 20](arquitetura/04-banco-de-dados.md#20-virada-para-o-manual).
- O histórico da fase 2 fica nos PRs e no git. Os guias de conexão e inspeção do Pluggy foram apagados.

---

## 7. Arquitetura

### 7.1 Stack
| Camada | Tecnologia |
|---|---|
| Front-end | **Angular 22** (TypeScript 6, zoneless, signals, Signal Forms), Tailwind CSS 4 + DaisyUI 5 (todos os temas, escolhidos por usuário), ícones lucide, mobile-first, responsivo |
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

> Padrões de organização e código seguem o repositório de referência `base-saas` (ver [referencia-base-saas.md](referencia-base-saas.md)), detalhados na [arquitetura](arquitetura/README.md).

### 7.2 Estrutura do monorepo

`backend/` (NestJS), `frontend/` (Angular), `packages/shared/` (contratos compartilhados), `supabase/` (migrations, testes pgTAP, seed local), `scripts/` (backup e geração de tipos), `docs/` e `.github/workflows/`. Detalhes em [arquitetura 01](arquitetura/01-monorepo.md).

### 7.3 Implantação
- **Mesmo domínio para front e API**: um único projeto na Vercel com dois *Services* (Angular e NestJS), configurados no `vercel.json`, que manda `/api/*` para o NestJS. Isso evita CORS e permite o cookie *first-party* do refresh token.
- NestJS roda como **função serverless** na Vercel. Tem *cold start* (1–2 s na primeira requisição após inatividade), aceitável para dois usuários.
- Segredos (chave secreta do Supabase, pepper de senha, segredo do JWT, segredo do cron, chave do Resend) somente em **variáveis de ambiente** da Vercel/GitHub, nunca no repositório.

### 7.4 Jobs agendados
- **Vercel Cron** chama endpoints protegidos do Nest (com segredo):
  - um único job diário (`daily-planning`): geração das ocorrências de compromissos do mês, lembretes e avisos.
- Não há job de sincronização com bancos (seção 6).
- O job é idempotente e registra a execução em log.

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
  4. guarda o resultado como release do repositório privado `financeiro-backups`, fora da Supabase.
- **Retenção**: diários dos últimos 30 dias + um por mês, mantido indefinidamente.
- **Teste de restauração** automático, todo mês: restaura o último backup num Supabase local no runner e confere as contagens com o manifesto.
- **Runbook** de restauração em [arquitetura 04, seção 13.5](arquitetura/04-banco-de-dados.md#135-runbook-restaurar-produção).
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

> As colunas de auditoria (`created_at`, `created_by`, `updated_at`, `updated_by`) estão omitidas abaixo. Existem em todas as tabelas, menos `notifications`, `login_attempts` e `audit_logs`. Fonte da verdade: as migrations em `supabase/migrations` e as tabelas das seções 14 a 21 da [arquitetura 04](arquitetura/04-banco-de-dados.md).

| Tabela | Campos principais |
|---|---|
| `users` | name, email, hashed_password, archived_at |
| `refresh_tokens` | user_id, hashed_token, expires_at, revoked_at |
| `password_reset_tokens` | user_id, hashed_token, expires_at, used_at |
| `institutions` | name, archived_at |
| `accounts` | owner_id → users (null = casal), institution_id, type, nickname, opening_balance_cents, opening_balance_date, closing_day e due_day (só cartão), archived_at |
| `categories` | kind ('expense'/'income'), name, sort_order, archived_at · `UNIQUE(kind, lower(name))` entre ativas |
| `subcategories` | category_id, name, is_private, is_essential, sort_order, archived_at · `UNIQUE(category_id, lower(name))` entre ativas |
| `transactions` | account_id, transaction_date, reference_month, amount_cents, type, description, transfer_id, installment_number, installment_count, purchase_date, archived_at |
| `transaction_items` | transaction_id, subcategory_id, amount_cents, notes |
| `split_shares` | transaction_item_id, person_id, expected_amount_cents · `UNIQUE(transaction_item_id, person_id)` |
| `refund_links` | refund_transaction_id, kind (share/item/credit/income), split_share_id, transaction_item_id, person_id (crédito), income_subcategory_id (excedente como receita), amount_cents |
| `refund_write_offs` | split_share_id, amount_cents, subcategory_id, reference_month, reason, archived_at |
| `attachments` | transaction_id, storage_path, file_name, mime_type, size_bytes, archived_at |
| `people` | name, pix_key, notes, archived_at |
| `commitments` | name, kind, subcategory_id, recurrence, due_day, amount_type, payer_id, default_account_id, payment_method, is_essential, reminder_days_before, start_month, archived_at |
| `commitment_amounts` | commitment_id, amount_cents, valid_from |
| `commitment_occurrences` | commitment_id, reference_month, due_date, expected_amount_cents, is_amount_manual, status, transaction_id, notes |
| `occurrence_dismissals` | user_id, occurrence_id, transaction_id, dismissed_at (o "Não" da pergunta do formulário) |
| `budget_lines` | category_id, amount_cents, emergency_amount_cents, valid_from |
| `budget_months` | reference_month, mode ('normal'/'emergency') |
| `budget_month_overrides` | reference_month, category_id, amount_cents, emergency_amount_cents |
| `allowances` | user_id, kind ('basic'/'extra'), amount_cents, valid_from |
| `allowance_allocations` | user_id, reserve_id, investment_movement_id, amount_cents, allocated_on, archived_at |
| `investment_snapshots` | account_id, snapshot_date, balance_cents (sempre informado à mão) |
| `investment_movements` | account_id, kind ('deposit'/'withdrawal'/'adjustment'), movement_date, gross_cents, income_tax_cents, iof_cents, net_cents (gerado), transfer_id, description, archived_at |
| `reserves` | name, description, target_cents, target_date, priority, archived_at |
| `reserve_accounts` | reserve_id, account_id, share_kind ('full'/'amount'/'percent'), share_value, valid_from, valid_to |
| `financing_contracts` | account_id, principal_cents, contract_date, system ('sac'), annual_rate_bp, term_months, initial_balance_cents, first_installment_number, first_due_date |
| `financing_installments` | contract_id, number, due_date, total_cents, amortization_cents, interest_cents, insurance_cents, fees_cents, paid_on, transaction_id |
| `financing_prepayments` | contract_id, prepaid_on, amount_cents, mode, reported_balance_cents, transfer_id, archived_at |
| `notifications` | user_id, type, reference_key, title, body, link, created_at, read_at, resolved_at, emailed_at (sem colunas de auditoria) |
| `notification_preferences` | user_id, type, email |
| `audit_logs` | table_name, record_id, operation, user_id, occurred_at, old_data (jsonb), new_data (jsonb) |
| `login_attempts` | email, ip, succeeded, user_id, attempted_at (limite de tentativas e histórico de acessos; sem colunas de auditoria) |

> As faturas de cartão não têm tabela: são calculadas a partir das compras, dos pagamentos e dos dias de fechamento e vencimento do cartão. As tabelas da integração (`open_finance_connections`, `provider_credentials`, `sync_runs`, `rules`, `match_dismissals`, `card_bills`) saem na virada para o manual ([arquitetura 04, seção 20](arquitetura/04-banco-de-dados.md#20-virada-para-o-manual)).

### 8.2 Auditoria detalhada
- *Trigger* genérico em todas as tabelas de negócio grava em `audit_logs` o estado anterior e posterior a cada INSERT/UPDATE/DELETE. Colunas sensíveis (`hashed_password`) ficam fora do log, e as tabelas de tokens não são registradas ([arquitetura 04, seção 6](arquitetura/04-banco-de-dados.md#6-auditoria)).
- O `user_id` do log vem de `updated_by`/`created_by` do próprio registro (preenchido pelo back-end).
- Ao exibir o log, o back-end aplica a regra de privacidade P2.
- O log de auditoria é **somente inserção** (sem UPDATE/DELETE).

---

## 9. Segurança

- Senhas com bcrypt + pepper, tokens guardados só como hash, rotação de refresh token, limitação de tentativas e sessões revogáveis (seção 4).
- **Nenhuma chave do Supabase no front-end.** O navegador fala apenas com a API Nest.
- RLS ativado sem políticas em todas as tabelas; bucket de Storage privado.
- Nenhuma credencial de terceiros é guardada no banco. Os segredos do app (Supabase, JWT, pepper, cron, Resend) ficam só em variáveis de ambiente.
- HTTPS obrigatório, HSTS, CSP restritiva, cabeçalhos de segurança (Helmet). Proteção CSRF nas rotas que usam o cookie do refresh token (`SameSite=Strict` + cabeçalho próprio).
- Validação de entrada em todos os endpoints (DTOs com class-validator).
- Upload de anexos: limite de tamanho e tipos permitidos (PDF, JPG, PNG, HEIC); URLs de download assinadas e de curta duração.
- Endpoints de cron protegidos por segredo.
- Verificação automática de dependências (audit/Dependabot): **ainda não configurada**.
- Regras de autorização no back-end: privacidade P2 aplicada em **todas** as respostas (listas, detalhes, buscas, exportações, auditoria).

---

## 10. Requisitos não funcionais

- **Mobile-first**: todas as telas utilizáveis em celular, com lançamento rápido em poucos toques.
- Idioma: português (Brasil); moeda BRL; formatos de data e número brasileiros.
- Desempenho: telas principais em < 2 s (desconsiderando o *cold start*).
- Testes: unitários para regras de negócio (reembolsos, orçamento, competência, fatura do cartão, parcelas, rendimento, privacidade) e testes de integração para os repositórios.
- Observabilidade: logs estruturados da API e das execuções dos jobs.

---

## 11. Telas (visão inicial)

1. Login e redefinição de senha
2. Painel do mês
3. Lançamento rápido (atalho no menu)
4. Transações (lista com filtros, detalhe, lançamento manual, compra parcelada, divisão em itens, anexos)
5. Contas (lista, detalhe, saldos)
6. Cartões (faturas calculadas, parcelas futuras, limite comprometido)
7. Contas da casa / compromissos (calendário do mês, status, quem pagou)
8. Orçamento (mês, modo Normal/Emergência)
9. Mesada (saldo do mês, acumulado, destinação)
10. A receber (por pessoa)
11. Investimentos
12. Reservas
13. Financiamento
14. Relatórios
15. Configurações: categorias, pessoas, avisos e aparência (o tema do DaisyUI de cada um). As mesadas ficam em Planejamento; não há tela de usuários nem de sessões; a auditoria é o "Histórico" de cada registro

---

## 12. Roadmap

| Fase | Entregas |
|---|---|
| **0 — Fundação** | Monorepo, Angular + Nest, Supabase CLI, primeiras migrations (usuários, tokens, auditoria), CI/CD, deploy na Vercel, autenticação (login, refresh, redefinição de senha por e-mail), backup automatizado |
| **1 — Núcleo** | Contas, categorias, transações manuais com itens, transferências, anexos, privacidade da mesada, painel simples |
| **2 — Open Finance** | **Abandonada em 2026-11-30** (seção 6). Foi entregue e depois removida. Os cartões (fatura calculada, compra parcelada) foram refeitos para o lançamento manual na virada |
| **Virada para o manual** | Remoção da integração, das regras, da caixa "A revisar" e das sugestões automáticas; limpeza do banco; cartões com dia de fechamento e vencimento ([04, seção 20](arquitetura/04-banco-de-dados.md#20-virada-para-o-manual)) |
| **3 — Planejamento** | Compromissos e ocorrências, lembretes, orçamento com vigência, modo Emergência, mesada básica/extra, previsto x realizado ([casos de uso](arquitetura/diagramas/casos-de-uso.md#fase-3--especificação-dos-casos-de-uso), [modelo](arquitetura/04-banco-de-dados.md#17-fase-3-planejamento)) |
| **4 — Terceiros e benefícios** | Pessoas, reembolsos/baixas, área "A receber", Caju ([casos de uso](arquitetura/diagramas/casos-de-uso.md#fase-4--especificação-dos-casos-de-uso), [modelo](arquitetura/04-banco-de-dados.md#18-fase-4-terceiros-e-benefícios)) |
| **5 — Patrimônio** | Investimentos (retratos de saldo e movimentos manuais, rendimento), reservas (com a destinação da sobra da mesada), financiamento |
| **6 — Relatórios e refinamentos** | Relatórios (despesas por categoria, evolução, receitas por fonte), CSV dos lançamentos, histórico no registro, aviso de retrato das caixinhas, faturas no Início e PWA instalável ([casos de uso](arquitetura/diagramas/casos-de-uso.md#fase-6--especificação-dos-casos-de-uso)) |
| **7 — Segurança reforçada** | 2FA (TOTP) com códigos de recuperação |

---

## 13. Pendências e decisões

### 13.1 Em aberto

Nenhuma pendência técnica. As que dependiam do Open Finance foram encerradas na virada para o manual (2026-11-30):

| # | Pendência | Desfecho |
|---|---|---|
| 1 | Caixinhas Nubank / Reserva Itaú pela API | **Encerrada:** uma conta de investimento manual por caixinha, com retrato de saldo e movimentos (5.13). A Reserva Itaú entra quando a Josy quiser |
| 2 | Caju via Open Finance | **Encerrada:** manual, com lançamento rápido (5.10) |
| 3 | Financiamento da Caixa via Open Finance | **Encerrada:** manual pelo contrato (5.15) |
| 4 | Webhooks do Pluggy | **Encerrada:** a integração saiu (seção 6) |

### 13.2 Decididas (2026-11-30, virada para o manual)

| Tema | Decisão |
|---|---|
| Lançamentos importados | Arquivados; as contas viram manuais e o saldo inicial é conferido à mão |
| Regras automáticas | Removidas, sem substituto |
| Cartões | Dia de fechamento e de vencimento no cartão; fatura calculada pelo app; compra parcelada "em N vezes" no lançamento |
| Caixa "A revisar" e sugestões | Removidas; a sugestão "isto paga a conta da casa?" passa para o formulário; reembolso e transferência seguem nas telas próprias |
| Investimentos | Só retrato de saldo e movimentos manuais |

### 13.3 Decididas (2026-11-16)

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

- Caixinhas do Nubank — https://nubank.com.br/nu/caixinhas
- Lançamento do Nubank Croma (Alta Renda Blog, jul/2026) — https://altarendablog.com.br/2026/07/28/nubank-lanca-croma-novo-segmento-tem-cartao-platinum-cashback-pontos-caixinha-a-120-do-cdi-e-beneficios-exclusivos/
- Supabase CLI — migrations e geração de tipos — https://supabase.com/docs/guides/cli
