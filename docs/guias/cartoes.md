# Cartões de crédito

Os cartões são lançados à mão, como todas as contas. O app calcula a fatura de cada mês a partir das compras, dos pagamentos e de dois dias que você informa no cartão.

> Regras em [casos de uso, UC-18](../arquitetura/diagramas/casos-de-uso.md#uc-18-gerenciar-cartões-faturas-e-parcelamentos).

## Configurar o cartão

Em **Contas**, na conta do tipo *Cartão de crédito*:

- **Dia do fechamento**: o dia em que a fatura fecha (está no app do banco). Como nos bancos, a fatura fecha no começo desse dia: compras feitas **no próprio dia do fechamento** ou depois dele já vão para a fatura seguinte.
- **Dia do vencimento**: o dia em que a fatura vence.
- Num mês mais curto (ex.: dia 31 em fevereiro), vale o último dia do mês.
- **Saldo inicial**: o que você devia no cartão na data do saldo, negativo (ex.: −R$ 1.200,00).

Sem os dois dias, a tela do cartão pede para informá-los antes de montar as faturas.

## Lançar uma compra

Em **Novo lançamento** (ou no **Rápido**), escolha o cartão como conta e lance a despesa normalmente.

- No cartão, o campo de mês é a **Fatura**: já vem como a fatura em que a compra cai (pelo vencimento). Dá para trocar na mão, se precisar.
- Embaixo aparece **"Vence em 08/12 · conta em novembro"**: o mês em que a compra conta (a competência) sai da fatura e da escolha do dono do cartão (veja abaixo).

| Fecha / vence | Data da compra | Fatura |
|---|---|---|
| dia 1 / dia 8 | 31/out | fecha 01/nov, vence 08/nov → nov/2026 |
| dia 1 / dia 8 | 01/nov | fecha 01/dez, vence 08/dez → dez/2026 |
| dia 1 / dia 8 | 02/nov | fecha 01/dez, vence 08/dez → dez/2026 |
| dia 25 / dia 5 | 24/nov | fecha 25/nov, vence 05/dez → dez/2026 |
| dia 25 / dia 5 | 25/nov | fecha 25/dez, vence 05/jan → jan/2027 |

## Em que mês a compra conta

Cada um escolhe em **Configurações › Cartões**, e vale para os cartões de que é dono:

- **No mês do vencimento da fatura** (padrão): para quem paga a fatura com o dinheiro que entra no mês em que ela vence. Ex.: fecha dia 29 e vence dia 5; as compras de 29/out a 28/nov vencem em 05/dez e contam em **dezembro**.
- **No mês anterior ao vencimento**: para quem paga a fatura com o dinheiro que entrou no mês das compras. Ex.: fecha dia 1 e vence dia 8; as compras de 01/nov a 30/nov vencem em 08/dez e contam em **novembro**.

A fatura não muda, só o mês em que as compras aparecem no Início, no Planejamento e nos Relatórios. Trocar a escolha recalcula na hora todos os lançamentos dos seus cartões. O cartão do casal conta sempre no mês do vencimento.

## Compra parcelada

Numa despesa no cartão, o formulário mostra **Parcelas** (1 = à vista; de 2 a 48):

- o app cria todas as parcelas de uma vez, uma por fatura ("parcela 1/10", "2/10"…);
- o valor de cada parcela é o total dividido pelas vezes; os centavos que sobram ficam na primeira (o formulário mostra "3× de R$ 33,33 (a primeira de R$ 33,34)");
- os itens e a divisão com pessoas valem para todas as parcelas, na proporção do valor (veja [terceiros](terceiros.md#compra-parcelada));
- mudar os itens de uma parcela muda as outras da mesma compra; excluir uma parcela exclui só ela.

## Fatura

Em **Contas › cartão › Faturas e parcelas**:

- **Em aberto nas faturas fechadas** e **comprometido** (as parcelas que ainda vão cair);
- as **compras parceladas**, com o total e quantas parcelas faltam;
- cada **fatura**: fechamento, vencimento, total (compras menos estornos), quanto já foi pago e o status: **aberta** (ainda não fechou), **paga em parte**, **em aberto** ou **paga**.

## Pagar a fatura

Lance uma **transferência** da conta corrente para o cartão. O pagamento não conta como despesa: as despesas são as compras.

Os pagamentos quitam as faturas mais antigas primeiro. Pagou só uma parte? Lance o valor pago; o resto continua em aberto.

## Aviso

Até três dias antes do vencimento de uma fatura fechada com valor a pagar, o dono do cartão (os dois, no cartão do casal) recebe o aviso **Fatura a vencer** (na central e, se quiser, por e-mail), por exemplo "Fatura do Nubank vence em 08/12 · Compras de 01/11 a 30/11 · em aberto: R$ 1.687,69". Abrir o aviso leva à tela do cartão com **essa** fatura em destaque. Ele some sozinho quando os pagamentos quitam a fatura.

Se o último dia para pagar é a véspera do vencimento do banco, informe esse dia como vencimento.

## Estorno

Um estorno no cartão é um **Reembolso** na conta do cartão, vinculado à compra (veja [terceiros](terceiros.md#reembolsos)). Ele abate a despesa no mês da compra e reduz a fatura em que cai.
