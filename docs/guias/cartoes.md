# Cartões de crédito

Os cartões são lançados à mão, como todas as contas. O app calcula a fatura de cada mês a partir das compras, dos pagamentos e de dois dias que você informa no cartão.

> Entra com o PR dos cartões manuais da virada para o manual (2026-11-30). Regras em [casos de uso, UC-18](../arquitetura/diagramas/casos-de-uso.md#uc-18-gerenciar-cartões-faturas-e-parcelamentos).

## Configurar o cartão

Em **Contas**, na conta do tipo *Cartão de crédito*:

- **Dia de fechamento**: o dia em que a fatura fecha (está no app do banco). Compras depois desse dia vão para a fatura seguinte.
- **Dia de vencimento**: o dia em que a fatura vence.
- Num mês mais curto (ex.: dia 31 em fevereiro), vale o último dia do mês.
- **Saldo inicial**: o que você devia no cartão na data do saldo, negativo (ex.: −R$ 1.200,00).

Trocar os dias vale para as faturas que ainda não fecharam.

## Lançar uma compra

Em **Novo lançamento** (ou no **Rápido**), escolha o cartão como conta e lance a despesa normalmente.

- A **competência** já vem como o mês da fatura em que a compra cai. Ex.: fechamento no dia 5; uma compra em 10/nov cai na fatura que fecha em 05/dez e conta em **dez/2026** no orçamento.
- Dá para trocar a competência na mão, se precisar.

| Fechamento | Data da compra | Fatura (competência) |
|---|---|---|
| dia 5 | 03/nov | fecha 05/nov → nov/2026 |
| dia 5 | 05/nov | fecha 05/nov → nov/2026 |
| dia 5 | 06/nov | fecha 05/dez → dez/2026 |
| dia 30 | 15/fev | fecha 28/fev → fev/2027 |

## Compra parcelada

No formulário, marque **Parcelado** e informe **em quantas vezes** (2 a 48):

- o app cria uma parcela por fatura, cada uma com "parcela 1/10", "2/10"…;
- o valor de cada parcela é o total dividido pelas vezes; os centavos que sobram ficam na primeira;
- os itens e a divisão com pessoas valem para todas as parcelas (veja [terceiros](terceiros.md#compra-parcelada));
- ao editar ou excluir uma parcela, o app pergunta se vale só para ela ou também para as próximas.

## Fatura

Em **Contas › cartão**, cada mês mostra:

- **Compras**: as despesas (menos os estornos) que caem naquela fatura;
- **Pagamentos**: o que você transferiu para o cartão depois do fechamento;
- **Saldo** e **vencimento**, com o status: **aberta** (ainda não fechou), **fechada** (falta pagar) ou **paga**.

A tela mostra também as **parcelas futuras** de cada compra parcelada e o **limite comprometido** (a fatura atual mais as parcelas que ainda vão cair).

## Pagar a fatura

Lance uma **transferência** da conta corrente para o cartão. O formulário sugere o saldo da última fatura fechada. O pagamento não conta como despesa: as despesas são as compras.

Pagou só uma parte? Lance o valor pago; o resto continua como saldo da fatura.

## Aviso

Três dias antes do vencimento de uma fatura fechada com valor a pagar, o dono do cartão recebe o aviso **Fatura a vencer** (na central e, se quiser, por e-mail). Ele some sozinho quando os pagamentos quitam a fatura.

## Estorno

Um estorno no cartão é um **Reembolso** na conta do cartão, vinculado à compra (veja [terceiros](terceiros.md#reembolsos)). Ele abate a despesa no mês da compra e reduz a fatura em que cai.
