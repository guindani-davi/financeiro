# Planejamento

Em **Planejamento** (no menu; "Plano" no celular). Tudo aqui é do casal: os dois veem e alteram, e fica registrado no log.

## Contas da casa

Cada **compromisso** é algo que se repete todo mês: conta de luz, condomínio, internet, salário, aulas.

### Cadastrar

Em **Novo compromisso**:

- **Nome**, **tipo** (despesa ou receita) e **subcategoria**. A mesada não entra: os compromissos são do casal.
- **Vence no dia**: num mês mais curto, vale o último dia (dia 31 em fevereiro vira 28 ou 29).
- **Como é o valor**:
  - **Fixo**: o mesmo todo mês (internet, condomínio);
  - **Estimado**: a média das 3 últimas contas pagas (luz, água); sem histórico, o valor de partida;
  - **Informado a cada mês**: aparece como "a informar" até alguém digitar (parcela do apartamento).
- **Começa em**: o primeiro mês que aparece.
- **Responsável**, **conta habitual**, **meio de pagamento** e **quantos dias antes lembrar** (ver [Avisos](#avisos)).
- **Essencial**: continua no previsto do modo Emergência.

### Mudar o valor

Em **Editar compromisso**, preencha **Novo valor** e **Vale a partir de**. Os meses anteriores não mudam. Para mudar só um mês, use **Mudar previsto** na conta daquele mês.

### O mês

A tela mostra as contas do mês por vencimento, com **Previsto**, **Pago** e **A pagar** (na aba Receitas: recebido e a receber). Use as setas para ir a outros meses: os meses futuros aparecem sozinhos.

- **Atrasada**: passou do vencimento e ninguém ligou o pagamento.
- **Ligar pagamento**: mostra os lançamentos de até 15 dias antes ou depois do vencimento e, no cartão de crédito, as compras da fatura daquele mês (a competência, não a data da compra), ainda não ligados a outra conta. Escolha o que pagou. A conta fica **Paga**, com o valor, a data, a conta e quem pagou (o dono da conta). Só despesa paga conta (e só receita é entrada prevista).
- **Informar valor** / **Mudar previsto**: o valor daquele mês. **Voltar ao calculado** desfaz.
- **Pular**: o mês não teve a conta (ex.: isenção), com o motivo.
- **Desfazer**: paga ou pulada volta a prevista.

Se o lançamento ligado for excluído, a conta volta a prevista.

### Pergunta ao lançar

Ao salvar uma despesa (ou receita) no formulário, com um item na subcategoria de uma conta da casa ainda prevista e data até 10 dias antes ou depois do vencimento dela (no cartão de crédito, quando a compra cai na fatura daquele mês), o formulário pergunta **"Isto paga [conta] de [mês]?"**:

- **Sim** liga o lançamento à conta, que fica **Paga**;
- **Não** fecha a pergunta, que não volta para esse lançamento e essa conta (dá para ligar depois, pela conta).

O lançamento rápido não pergunta (ligue depois, pela conta). Não há regras automáticas nem caixa "A revisar" (saíram na virada para o manual, em 2026-11-30).

### Arquivar

**Arquivar** tira o compromisso dos próximos meses. O mês atual e os anteriores ficam como estão. **Reativar** traz de volta.

## Orçamento

Em **Planejamento › Orçamento**, por mês e **por categoria de despesa**:

- **Definir orçamento** / **Editar**: o valor e o **valor em emergência** (começa igual; 0 tira a categoria no modo Emergência).
  - **A partir deste mês**: cria uma versão; os meses anteriores não mudam.
  - **Só neste mês**: ajusta um mês só. **Desfazer ajuste** volta à versão.
  - **Tirar orçamento**: a categoria fica sem orçamento a partir deste mês.
- Cada categoria mostra o **gasto** (lançamentos com competência no mês), o **a pagar** (contas da casa ainda previstas) e quanto **sobra** ou **estourou**. As contas "a informar" aparecem à parte, sem somar.
- **Por subcategoria** abre o detalhe; a mesada do outro aparece só como um total ("Mesada — Josy").
- **Mesada** não tem orçamento manual: vem do valor das mesadas.
- **Receitas**: previstas (contas da casa de receita) × recebidas.

### Modo Emergência

O botão **Emergência** troca o modo do mês (qualquer um dos dois, fica no log): valem os valores de emergência e as contas da casa **não essenciais** saem do "a pagar" e aparecem como "a cortar".

## Mesada

Em **Planejamento › Mesada**, mês a mês:

- **A sua mesada**: o valor do mês (básica + extra), quanto você gastou (por subcategoria), quanto falta ou quanto estourou, e o **acumulado**.
- **A do outro**: só o total gasto contra o valor e o acumulado (a privacidade da mesada).
- **Gasto da mesada** = lançamentos nas subcategorias privadas (Mesada básica, Mesada extra), nas contas da própria pessoa, pela competência.
- **Sobra do mês** = mesada − gasto; se estourou, a sobra é zero. O **acumulado** soma as sobras desde o primeiro mês com mesada (o estouro não desconta), menos o que você destinou a reservas.
- **Destinar a uma reserva**: na sua mesada, escolha um aporte dos últimos 60 dias numa caixinha vinculada a uma reserva e o valor (até o acumulado). O valor sai do acumulado; **Desfazer** devolve. Veja [reservas](reservas.md).
- **Alterar valores**: qualquer um dos dois altera a mesada básica e a extra de qualquer um, a partir de um mês (fica no log). Os meses anteriores não mudam.
- No **modo Emergência**, vale só a básica.
- No **Orçamento**, a categoria Mesada orça a soma das mesadas dos dois.

## Início

O Início mostra o resumo do orçamento (nas categorias com orçamento: gasto + a pagar de quanto foi orçado) e as **contas a vencer** nos próximos 7 dias, inclusive as atrasadas.

## Avisos

Todo dia de manhã (7h) o app gera os avisos e manda **um e-mail-resumo** por pessoa:

| Aviso | Quando | Para quem | E-mail (padrão) |
|---|---|---|---|
| Conta da casa a vencer | dentro da antecedência do compromisso | responsável (ou os dois, se for do casal) | sim |
| Conta da casa atrasada | passou do vencimento sem pagamento | idem | sim |
| Valor a informar | conta "informada a cada mês" sem valor, perto do vencimento | idem | sim |
| Fatura a vencer | fatura calculada fechada com valor a pagar, 3 dias antes do vencimento ([cartões](cartoes.md)) | dono do cartão | sim |
| Saldo da caixinha a registrar | no último dia do mês, caixinha sem retrato de saldo naquele mês ([investimentos](investimentos.md)) | dono da caixinha (os dois, se for do casal) | sim |

- O **sino** no topo mostra quantos estão em aberto. A **central** (clicar no sino) lista os avisos; abrir um marca como lido e leva ao assunto. **Marcar todos como lidos** limpa o sino.
- Quando o assunto se resolve (a conta foi paga ou pulada, os pagamentos quitaram a fatura, o retrato do mês foi registrado), o aviso aparece como **resolvido** e sai do sino sozinho.
- Cada aviso é gerado uma vez só (o job pode rodar de novo sem repetir).
- **Configurações › Avisos**: escolha quais tipos chegam por e-mail. A central mostra todos.
- Nenhum aviso cita mesada ou lançamentos privados.

## Implantação

O job diário `GET /api/jobs/daily-planning` (cron da Vercel às 7h de São Paulo) cria as contas do mês atual e do seguinte, gera os avisos e manda os e-mails-resumo (pelo provedor de `EMAIL_PROVIDER`, com links para `APP_URL`). É o único cron do app e usa o `CRON_SECRET`.
