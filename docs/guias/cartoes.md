# Cartões de crédito

Os cartões são lançados à mão, como todas as contas. O app calcula a fatura de cada mês a partir das compras, dos pagamentos e de dois dias que você informa no cartão.

> Regras em [casos de uso, UC-18](../arquitetura/diagramas/casos-de-uso.md#uc-18-gerenciar-cartões-faturas-e-parcelamentos).

## Configurar o cartão

Em **Contas**, na conta do tipo *Cartão de crédito*:

- **Dia do fechamento**: o dia em que a fatura fecha (está no app do banco). Compras depois desse dia vão para a fatura seguinte.
- **Dia do vencimento**: o dia em que a fatura vence.
- Num mês mais curto (ex.: dia 31 em fevereiro), vale o último dia do mês.
- **Saldo inicial**: o que você devia no cartão na data do saldo, negativo (ex.: −R$ 1.200,00).

Sem os dois dias, a tela do cartão pede para informá-los antes de montar as faturas.

## Lançar uma compra

Em **Novo lançamento** (ou no **Rápido**), escolha o cartão como conta e lance a despesa normalmente.

- A **competência** já vem como o mês do vencimento da fatura em que a compra cai.
- Dá para trocar a competência na mão, se precisar.

| Fecha / vence | Data da compra | Fatura (competência) |
|---|---|---|
| dia 3 / dia 10 | 03/nov | fecha 03/nov, vence 10/nov → nov/2026 |
| dia 3 / dia 10 | 04/nov | fecha 03/dez, vence 10/dez → dez/2026 |
| dia 25 / dia 5 | 25/nov | fecha 25/nov, vence 05/dez → dez/2026 |
| dia 25 / dia 5 | 26/nov | fecha 25/dez, vence 05/jan → jan/2027 |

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

Até três dias antes do vencimento de uma fatura fechada com valor a pagar, o dono do cartão (os dois, no cartão do casal) recebe o aviso **Fatura a vencer** (na central e, se quiser, por e-mail). Ele some sozinho quando os pagamentos quitam a fatura.

## Estorno

Um estorno no cartão é um **Reembolso** na conta do cartão, vinculado à compra (veja [terceiros](terceiros.md#reembolsos)). Ele abate a despesa no mês da compra e reduz a fatura em que cai.
