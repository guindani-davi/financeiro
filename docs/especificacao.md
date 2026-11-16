# Especificação — Controle Financeiro do Casal

> Versão 0.2 — 2026-11-16 · Status: **rascunho para revisão**
>
> 0.2: rateio de um gasto entre várias pessoas (seção 5.12).
>
> Decisões ainda em aberto aparecem como **⚠️ Pendência** ao longo do texto e estão reunidas na [seção 13](#13-pendências-e-decisões-em-aberto).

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
| P2 | **Privacidade da mesada** | Em subcategorias marcadas como privadas, o outro usuário vê o **valor** e a **data**, mas não a descrição, o estabelecimento, as notas nem os anexos. A privacidade vale dentro do app (não há criptografia por usuário). |
| P3 | **Histórico é sagrado** | Nada que tenha histórico é apagado: é **arquivado**. Valores que mudam com o tempo têm **vigência**. |
| P4 | **Flexibilidade** | Contas, categorias, mesadas, orçamentos, reservas e compromissos podem ser criados, alterados e arquivados pelo app, sem mexer em código. |
| P5 | **Auditoria total** | Toda tabela registra quem criou e quem alterou, e quando. Toda alteração fica num log. |
| P6 | **Exatidão** | Valores monetários são armazenados como **inteiros em centavos**. Saldos de investimento vêm da fonte (banco), não de estimativa. |
| P7 | **Segurança máxima** | O app está exposto na internet: 2FA obrigatório, nenhum acesso direto ao banco de dados pelo navegador, segredos criptografados. |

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
- Login com **e-mail + senha** (hash com Argon2id) e **2FA por TOTP obrigatório** (Google Authenticator, Authy etc.).
- **Códigos de recuperação** de uso único, gerados ao ativar o 2FA.
- Sessão em **cookie `HttpOnly`, `Secure`, `SameSite=Strict`**, com expiração por inatividade e expiração absoluta.
- **Limite de tentativas** de login, com bloqueio temporário após falhas consecutivas.
- Tela "Minhas sessões" para ver e encerrar sessões ativas.
- Registro de logins (sucesso e falha) no log de auditoria.

---

## 5. Requisitos funcionais

### 5.1 Instituições e contas

- Cadastro de **instituições** e **contas**. Cada conta tem: dono, instituição, tipo, apelido, moeda (BRL), saldo inicial com data, origem (Open Finance ou manual) e `arquivado_em`.
- Tipos de conta: `corrente`, `cartao_credito`, `investimento`, `beneficio`, `financiamento`.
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
- **Unicidade**: o nome da subcategoria é único **dentro da sua categoria** (`UNIQUE (categoria_id, lower(nome))`), e o nome da categoria é único dentro do seu tipo. Assim, "Saúde › Outros" e "Pet Shop › Outros" podem coexistir.
- Cada item de transação aponta para o **ID da subcategoria**; a categoria é deduzida dela.
- Atributos da subcategoria:
  - `privada` (bool): ativa a regra de privacidade P2 (ex.: Mesada).
  - `essencial` (bool): usada no modo Emergência (seção 5.8).
- **Uma subcategoria não troca de categoria.** Para "mover", cria-se uma nova e o usuário escolhe se reclassifica os itens antigos (a reclassificação fica auditada).
- Renomear é permitido (o histórico passa a exibir o novo nome). Arquivar esconde dos formulários.

**Carga inicial (despesas):**

| Categoria | Subcategorias |
|---|---|
| Moradia | Parcela do apartamento, Luz, Água, Internet, Gás, Condomínio |
| Limpeza | Limpeza |
| Alimentação | Mercado, Restaurante, Delivery *(sugestão: substitui "Alimentação menos Caju"; ver 5.10)* |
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
| `despesa` | Compra no mercado | Sim (despesa) |
| `receita` | Salário, aulas, cashback | Sim (receita) |
| `transferencia` | Pix do Davi para a noiva; conta → caixinha | **Não** |
| `pagamento_fatura` | Débito na conta pagando o cartão | **Não** (a despesa está nas compras do cartão) |
| `aporte` / `resgate` | Conta → caixinha e vice-versa | **Não** (movimento de investimento) |
| `reembolso` | Estorno de marketplace; Pix do pai | **Não**; abate a despesa original (5.11) |
| `ajuste` | Correção de saldo | Não |

- **Itens**: uma transação de despesa ou receita é dividida em **1..N itens**, cada um com subcategoria, valor e notas. A parte de um item que será paga por terceiros é definida pelo **rateio** (5.12), sem precisar dividir o item. A soma dos itens deve ser igual ao valor da transação.
- **Pagador**: é o dono da conta. Para contas da casa, "quem pagou" = dono da conta de onde saiu o dinheiro.
- **Anexos**: comprovantes (PDF ou imagem) ligados à transação, guardados no Supabase Storage (bucket privado).
- **Status de revisão**: `pendente` (chegou do banco e ninguém confirmou) ou `revisada`.
- **Transferências** ligam as duas pontas (saída numa conta, entrada na outra) por um `transferencia_id`. Quando as duas pontas vêm do Open Finance, o sistema tenta parear automaticamente (mesmo valor absoluto, datas próximas, contas do casal).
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

- Cada conta `cartao_credito` tem **faturas** (competência, data de fechamento, vencimento, valor total, status).
- As compras no cartão são despesas **na conta do cartão**, ligadas à fatura.
- **Parcelamento**: uma compra parcelada gera um registro de **compra parcelada** (valor total, nº de parcelas) e uma transação por parcela, cada uma na sua fatura. A tela mostra "parcela 3/10" e o **saldo futuro comprometido** por cartão.
- **Competência**: cada parcela conta no mês da **fatura em que cai**. ⚠️ Pendência: confirmar esse regime (alternativa: tudo no mês da compra).
- O **pagamento da fatura** (débito na conta corrente) é do tipo `pagamento_fatura` e é ligado à fatura; não conta como despesa.
- Estornos no cartão são `reembolso` e se ligam à compra original.

### 5.6 Compromissos recorrentes (contas da casa e entradas previstas)

Um **compromisso** descreve algo esperado e recorrente:
- nome, subcategoria, tipo (despesa ou receita), periodicidade (mensal; extensível para anual etc.);
- **dia de vencimento**;
- **tipo de valor**: `fixo`, `estimado` (sugestão = média dos últimos N meses) ou `informado_no_mes`;
- valor (com **vigência**: cada mudança cria uma nova versão "válida a partir de");
- responsável habitual, conta habitual, meio de pagamento (cartão, boleto, Pix, débito automático);
- `essencial` (para o modo Emergência);
- antecedência do lembrete (ex.: 3 dias antes);
- `arquivado_em`.

Exemplos de despesa: parcela do apartamento (informado no mês), luz e água (estimado), internet e condomínio (fixo), streaming (fixo).
Exemplos de receita: salários (estimado), venda de VA (fixo), aulas (fixo, mas pode mudar).

**Ocorrências**: o sistema gera a ocorrência de cada mês com o valor previsto e o status (`prevista`, `paga/recebida`, `atrasada`, `ignorada`). Quando a transação chega, o sistema sugere ligá-la à ocorrência (pela regra, pela subcategoria ou pelo valor/data). Uma ocorrência paga mostra quem pagou, de qual conta e o comprovante.

### 5.7 Lembretes e avisos

- Lembrete **X dias antes** do vencimento de cada ocorrência de despesa ainda não paga.
- Aviso de **ocorrência atrasada** (passou do vencimento sem transação ligada).
- Aviso de **fatura de cartão** perto do vencimento.
- Aviso de **transações pendentes de revisão** há mais de N dias.
- Canais: **central de notificações no app** (sempre). ⚠️ Pendência: canal externo (e-mail, Web Push/PWA, Telegram).
- Disparo por **job agendado** diário (ver 7.4).

### 5.8 Orçamento e modo Emergência

- O orçamento é definido **por mês**, em **categoria ou subcategoria**, com valor-limite. As linhas do orçamento têm **vigência**: definir um valor "a partir de jan/2027" não altera os meses anteriores. Cada mês herda a última versão vigente e pode ser ajustado individualmente.
- Cada linha herda (ou sobrescreve) o atributo `essencial` da subcategoria.
- **Modo do mês**: `normal` ou `emergencia`. No modo Emergência, linhas não essenciais (ex.: Mesada extra, streaming, lazer) saem do previsto. O modo pode ser trocado a qualquer momento e a troca é auditada.
- A tela de orçamento mostra, por categoria e subcategoria: **orçado, realizado, previsto até o fim do mês** (compromissos ainda não pagos) e o **saldo**.

### 5.9 Mesada

- Cada usuário tem **mesada básica** e **mesada extra**, ambas com valor e **vigência**.
- A mesada sai da conta do próprio usuário. Os gastos são lançados nas subcategorias `Mesada › Mesada básica` e `Mesada › Mesada extra` (ambas **privadas**).
- **Privacidade (P2)**: para o outro usuário, os itens privados aparecem como "Mesada — R$ X,XX — data", sem descrição, estabelecimento, notas, anexos nem dados de contraparte. A regra vale também para buscas, exportações e o log de auditoria. ⚠️ Pendência: confirmar se a data também deve ser oculta.
- **Saldo acumulado**: o app calcula, por usuário, quanto da mesada sobrou em cada mês e o **acumulado**.
- **Destinar sobra**: o usuário pode registrar que parte do acumulado foi destinada a uma reserva (gera um aporte ligado à reserva).
- Por padrão, o que o dono da conta classificar como mesada é privado. Quem é dono do item privado é o **dono da conta** da transação.

### 5.10 Benefícios (Caju)

- O Caju é uma conta do tipo `beneficio`, de **propriedade da noiva**.
- O crédito mensal entra como **Receita › Benefícios › Caju**, que é exibida **separada da renda em dinheiro**. No painel: "Renda: R$ 10.000 · Benefícios: R$ 2.000".
- Os gastos no Caju são despesas comuns (ex.: Alimentação › Mercado) na conta Caju.
- Relatórios de categoria mostram a **composição por tipo de conta**: "Alimentação: R$ 2.300 = Caju R$ 2.000 + bolso R$ 300".
- O orçamento pode ser analisado sobre o **total** ou sobre o **valor do bolso**.
- ⚠️ Pendência: verificar se o Caju está disponível pelo Open Finance/Pluggy. Se não estiver: lançamento manual rápido (mobile) ou importação de extrato.

### 5.11 Reembolsos, estornos e cashback

- **Estorno/reembolso**: é do tipo `reembolso`. Quando vem de uma pessoa (pai, mãe, amigos), é ligado às **partes do rateio** daquela pessoa (5.12). Quando não há pessoa (ex.: estorno de marketplace), é ligado **diretamente a um ou mais itens de despesa**. Em ambos os casos, informa-se o valor atribuído a cada vínculo.
- Relatórios mostram a despesa **líquida** (despesa − reembolsos ligados). Um reembolso nunca infla a renda.
- Um reembolso pode cobrir **vários** gastos e um gasto pode receber **vários** reembolsos parciais.
- **Cashback** é **receita** (Outras receitas › Cashback).

### 5.12 Terceiros, rateio e valores a receber

- Cadastro de **pessoas** (pai, mãe, amigos…), com `arquivado_em`.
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

- Contas `investimento` (ex.: Caixinha Turbo Nubank, Reserva Itaú).
- Movimentos: **aporte**, **resgate** (com valor bruto, **IR**, **IOF** e líquido, informados conforme o banco) e **ajuste**.
- **Saldo vem da fonte**: via Open Finance quando disponível; senão, o usuário registra um **snapshot de saldo** (data + valor do app do banco).
- **Rendimento do período** = saldo final − saldo inicial − aportes + resgates brutos. Bate exatamente com o banco, porque usa somente valores reais.
- **Estimativa de referência** (opcional): cálculo teórico (ex.: 120% do CDI até R$ 10 mil, conforme regra da Caixinha Turbo) para comparar com o real. É exibida como estimativa e nunca substitui o valor da fonte.
- Telas: saldo atual, evolução, aportes x resgates, rendimento por mês, IR/IOF pagos.

> Observação (pesquisa de nov/2026): a Caixinha Turbo do Nubank Croma rende 120% do CDI com liquidez imediata **até R$ 10 mil**; não há taxa; o IR segue a tabela regressiva e é descontado no resgate. Confirmar as condições vigentes no app do Nubank.

### 5.14 Reservas e metas

- **Reserva**: nome, descrição, valor-alvo (opcional), data-alvo (opcional), prioridade, `arquivado_em`.
- Vínculo **reserva ↔ contas de investimento** (integral ou por valor/percentual), **com vigência**. Hoje a reserva de emergência = Caixinha do Davi + Reserva Itaú da noiva. Se um dia unificarem, muda-se o vínculo sem perder o histórico.
- Saldo da reserva = soma dos saldos (ou partes) das contas vinculadas.
- Progresso: % do alvo, evolução mensal e projeção ("no ritmo atual, alvo em X meses").
- Reservas previstas: **Reserva de emergência** (atual) e **Amortização do financiamento** (futura). Outras podem ser criadas a qualquer momento.

### 5.15 Financiamento (Caixa, SAC)

- Cadastro do **contrato**: instituição, valor financiado, data, sistema (SAC), taxa, prazo, saldo devedor inicial.
- **Parcelas**: nº, vencimento, valor total e decomposição (**amortização, juros, seguros, taxas**), status, ligação com a transação de pagamento (boleto) e o comprovante.
- **Amortizações extras**: data, valor, modalidade (reduzir prazo ou parcela) e saldo devedor após.
- Painel: saldo devedor atual, total amortizado, juros pagos, parcelas restantes e projeção.
- A parcela entra no orçamento como **Moradia › Parcela do apartamento** (compromisso com valor `informado_no_mes`).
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

### 6.3 Campos esperados (a validar com dados reais)
- Data, valor, tipo (crédito/débito), descrição bruta, categoria sugerida pelo provedor, saldo;
- Pix: dados da contraparte (nome/documento), quando disponíveis;
- Cartão: dados da parcela (ex.: 3/10) e da fatura;
- Status (pendente/lançado).

> A descrição e a categoria do provedor são guardadas como **dados originais imutáveis**. O app nunca as sobrescreve; os ajustes ficam em campos próprios.

### 6.4 Riscos
- Caixinhas do Nubank e investimentos podem não vir pela API. **Plano B**: snapshots de saldo manuais + aportes/resgates lidos do extrato da conta corrente.
- Caju e financiamento da Caixa podem não estar disponíveis. **Plano B**: entrada manual.
- Conexões expiram e precisam de reautorização periódica no banco: o app avisa quando uma conexão estiver com erro.
- **Primeira tarefa técnica da fase 2**: conectar as contas reais e inspecionar os dados recebidos antes de finalizar o mapeamento.

---

## 7. Arquitetura

### 7.1 Stack
| Camada | Tecnologia |
|---|---|
| Front-end | **Angular** (TypeScript), mobile-first, responsivo |
| Back-end | **NestJS** (TypeScript), API REST |
| Banco de dados | **Supabase Postgres** |
| Acesso ao banco | **supabase-js** encapsulado em repositórios no Nest, sem ORM; tipos gerados com `supabase gen types` |
| Migrations / seed | **Supabase CLI** (`supabase/migrations`, `supabase/seed.sql`) |
| Arquivos | **Supabase Storage** (bucket privado, acessado só pelo back-end) |
| Hospedagem | **Vercel** (front e back) |
| Código | **GitHub** (repositório privado) |
| CI/CD | **GitHub Actions** → Vercel e Supabase |

### 7.2 Estrutura do monorepo (proposta)
```
financeiro/
├─ apps/
│  ├─ web/            # Angular
│  └─ api/            # NestJS
├─ packages/
│  └─ shared/         # tipos e contratos compartilhados (DTOs, enums, tipos gerados do banco)
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/     # todo o schema versionado
│  └─ seed.sql        # categorias iniciais, usuários (sem segredos)
├─ docs/
│  └─ especificacao.md
└─ .github/workflows/ # CI e deploy
```

### 7.3 Implantação
- **Mesmo domínio para front e API**: o projeto Angular na Vercel faz *rewrite* de `/api/*` para o projeto NestJS. Isso mantém os cookies de sessão como *first-party* e evita CORS.
- NestJS roda como **função serverless** na Vercel. Tem *cold start* (1–2 s na primeira requisição após inatividade), aceitável para dois usuários.
- Segredos (chave de serviço do Supabase, chave de criptografia, credenciais Pluggy) somente em **variáveis de ambiente** da Vercel/GitHub, nunca no repositório.

### 7.4 Jobs agendados
- **Vercel Cron** chama endpoints protegidos do Nest (com segredo):
  - sincronização Open Finance (diária);
  - geração de ocorrências de compromissos do mês;
  - lembretes e avisos (diário).
- Os jobs são idempotentes e registram execução em log.

### 7.5 CI/CD (GitHub Actions)
- **Em todo PR**: instalar dependências, lint, testes unitários (web e api), build, validação das migrations num Postgres efêmero (`supabase db reset` local) e checagem de que os tipos gerados estão atualizados.
- **No merge para `main`**: `supabase db push` (aplica as migrations em produção) → deploy da API e do front na Vercel.
- ⚠️ Pendência: ambientes. Proposta: **local** (Supabase CLI com Docker) + **produção**. Um ambiente de *staging* exigiria um segundo projeto Supabase.

### 7.6 Backups
- ⚠️ Pendência: o plano gratuito do Supabase tem recursos limitados de backup. Proposta: **GitHub Action noturna com `pg_dump`** criptografado, guardado em local privado (a definir).

---

## 8. Modelo de dados (visão lógica)

Convenções:
- PK `id uuid` em todas as tabelas.
- **Auditoria em todas as tabelas**: `created_at`, `created_by`, `updated_at`, `updated_by` (FK para `usuario`). `updated_at` é mantido por *trigger*; `created_by`/`updated_by` são preenchidos pelo back-end.
- Registros com histórico usam `arquivado_em timestamptz null` (sem `DELETE` físico).
- Valores monetários: `bigint` em **centavos**. Datas de negócio: `date`. Fuso: `America/Sao_Paulo`.
- **RLS ativado em todas as tabelas, sem políticas**: bloqueia o acesso pela API pública do Supabase. Só o back-end, com a chave de serviço, acessa.

### 8.1 Tabelas principais

| Tabela | Campos principais |
|---|---|
| `usuario` | nome, email, senha_hash, totp_secret (cripto), totp_ativo, arquivado_em |
| `sessao` | usuario_id, token_hash, criada_em, expira_em, ultimo_uso_em, ip, user_agent, revogada_em |
| `codigo_recuperacao` | usuario_id, codigo_hash, usado_em |
| `instituicao` | nome, codigo_provedor, arquivado_em |
| `conta` | dono_id → usuario, instituicao_id, tipo, apelido, saldo_inicial, data_saldo_inicial, origem, conexao_id, id_externo, arquivado_em |
| `conexao_open_finance` | usuario_id, provedor ('pluggy'), item_id_externo, status, ultimo_sync_em, erro |
| `credencial_provedor` | usuario_id, provedor, client_id, client_secret (cripto) |
| `execucao_sync` | iniciada_em, finalizada_em, status, contagens (jsonb), erro |
| `categoria` | tipo ('despesa'/'receita'), nome, ordem, arquivado_em · `UNIQUE(tipo, lower(nome))` |
| `subcategoria` | categoria_id, nome, privada, essencial, ordem, arquivado_em · `UNIQUE(categoria_id, lower(nome))` |
| `transacao` | conta_id, data, data_competencia, valor, tipo, descricao_original, descricao, contraparte (jsonb), origem, id_externo, status_banco ('pendente'/'lancada'/'cancelada'), status_revisao, transferencia_id, fatura_id, compra_parcelada_id, numero_parcela · `UNIQUE(origem, id_externo)` |
| `transacao_item` | transacao_id, subcategoria_id, valor, notas |
| `rateio_parte` | transacao_item_id, pessoa_id, valor_esperado · `UNIQUE(transacao_item_id, pessoa_id)` |
| `vinculo_reembolso` | transacao_reembolso_id, rateio_parte_id **ou** transacao_item_id (estorno sem pessoa), valor |
| `baixa_reembolso` | rateio_parte_id, valor, subcategoria_destino_id, motivo |
| `anexo` | transacao_id (ou outra entidade), caminho_storage, nome, mime, tamanho |
| `fatura` | conta_id, competencia, data_fechamento, data_vencimento, valor_total, status |
| `compra_parcelada` | conta_id, descricao, valor_total, qtd_parcelas, data_compra |
| `pessoa` | nome, chave_pix/documento (opcional, para regras), arquivado_em |
| `regra` | nome, prioridade, condicoes (jsonb), acoes (jsonb), ativa, arquivado_em |
| `compromisso` | nome, tipo, subcategoria_id, periodicidade, dia_vencimento, tipo_valor, responsavel_id, conta_padrao_id, meio_pagamento, essencial, dias_lembrete, arquivado_em |
| `compromisso_valor` | compromisso_id, valor, valido_de |
| `ocorrencia` | compromisso_id, competencia, vencimento, valor_previsto, status, transacao_id |
| `orcamento_linha` | categoria_id **ou** subcategoria_id, valor, essencial, valido_de |
| `orcamento_mes` | competencia, modo ('normal'/'emergencia') |
| `orcamento_ajuste_mes` | competencia, linha alvo, valor |
| `mesada` | usuario_id, tipo ('basica'/'extra'), valor, valido_de |
| `destinacao_mesada` | usuario_id, competencia, valor, reserva_id, transacao_id |
| `saldo_snapshot` | conta_id, data, valor, origem |
| `movimento_investimento` | conta_id, transacao_id, tipo ('aporte'/'resgate'/'ajuste'), data, valor_bruto, ir, iof, valor_liquido |
| `reserva` | nome, descricao, valor_alvo, data_alvo, prioridade, arquivado_em |
| `reserva_conta` | reserva_id, conta_id, modo ('integral'/'percentual'/'valor'), parametro, valido_de, valido_ate |
| `financiamento` | conta_id, contrato, valor_financiado, data_contrato, sistema ('SAC'), taxa_anual, prazo_meses, saldo_devedor_inicial |
| `financiamento_parcela` | financiamento_id, numero, vencimento, amortizacao, juros, seguros, taxas, total, status, transacao_id |
| `financiamento_amortizacao` | financiamento_id, data, valor, modalidade, saldo_devedor_apos, transacao_id |
| `notificacao` | usuario_id, tipo, titulo, corpo, referencia, lida_em |
| `auditoria` | tabela, registro_id, operacao, usuario_id, ocorrido_em, antes (jsonb), depois (jsonb) |

### 8.2 Auditoria detalhada
- *Trigger* genérico em todas as tabelas de negócio grava em `auditoria` o estado anterior e posterior a cada INSERT/UPDATE.
- O `usuario_id` do log vem de `updated_by`/`created_by` do próprio registro (preenchido pelo back-end).
- Ao exibir o log, o back-end aplica a regra de privacidade P2.
- O log de auditoria é **somente inserção** (sem UPDATE/DELETE).

---

## 9. Segurança

- 2FA obrigatório, Argon2id, limitação de tentativas, sessões revogáveis (seção 4).
- **Nenhuma chave do Supabase no front-end.** O navegador fala apenas com a API Nest.
- RLS ativado sem políticas em todas as tabelas; bucket de Storage privado.
- Segredos sensíveis (TOTP, credenciais Pluggy) **criptografados na aplicação** (AES-256-GCM) com chave em variável de ambiente.
- HTTPS obrigatório, HSTS, CSP restritiva, cabeçalhos de segurança (Helmet), proteção CSRF.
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

1. Login + 2FA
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
| **0 — Fundação** | Monorepo, Angular + Nest, Supabase CLI, primeiras migrations (usuário, auditoria), CI/CD, deploy na Vercel, autenticação com 2FA |
| **1 — Núcleo** | Contas, categorias, transações manuais com itens, transferências, anexos, privacidade da mesada, painel simples |
| **2 — Open Finance** | Meu Pluggy (inspeção dos dados reais primeiro), sync diário, caixa de entrada, regras automáticas, cartões/faturas/parcelas |
| **3 — Planejamento** | Compromissos e ocorrências, lembretes, orçamento com vigência, modo Emergência, mesada básica/extra, previsto x realizado |
| **4 — Terceiros e benefícios** | Pessoas, reembolsos/baixas, área "A receber", Caju |
| **5 — Patrimônio** | Investimentos (snapshots, movimentos, rendimento), reservas, financiamento |
| **6 — Relatórios e refinamentos** | Relatórios completos, exportação, PWA/notificações externas |

---

## 13. Pendências e decisões em aberto

| # | Pendência | Proposta atual |
|---|---|---|
| 1 | Caixinhas Nubank / reserva Itaú vêm pela API do Meu Pluggy? | Testar no início da fase 2; plano B: snapshots manuais |
| 2 | Caju está disponível via Open Finance? | Provavelmente não; lançamento manual ou importação de extrato |
| 3 | Financiamento da Caixa via Open Finance? | Testar; plano B: entrada manual por contrato |
| 4 | Competência de compras parceladas | Cada parcela no mês da sua fatura |
| 5 | Privacidade da mesada: ocultar também a data? | Mostrar valor e data; ocultar o resto |
| 6 | Canal externo de notificações | E-mail ou Web Push (PWA); definir |
| 7 | Ambientes | Local + produção; staging opcional |
| 8 | Backups | `pg_dump` noturno via GitHub Actions; definir destino |
| 9 | Domínio próprio? | Definir (ou usar o domínio `*.vercel.app`) |
| 10 | Subcategorias de Alimentação | Substituir "Alimentação menos Caju" por Mercado/Restaurante/Delivery |
| 11 | Webhooks Pluggy no plano gratuito | Verificar; senão, cron diário |

---

## 14. Referências

- Meu Pluggy — https://www.pluggy.ai/meu-pluggy
- Caixinhas do Nubank — https://nubank.com.br/nu/caixinhas
- Lançamento do Nubank Croma (Alta Renda Blog, jul/2026) — https://altarendablog.com.br/2026/07/28/nubank-lanca-croma-novo-segmento-tem-cartao-platinum-cashback-pontos-caixinha-a-120-do-cdi-e-beneficios-exclusivos/
- Supabase CLI — migrations e geração de tipos — https://supabase.com/docs/guides/cli
