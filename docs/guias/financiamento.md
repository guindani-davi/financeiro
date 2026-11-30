# Financiamento (Caixa, SAC)

> Regras em [casos de uso, UC-55 e UC-56](../arquitetura/diagramas/casos-de-uso.md#uc-55-gerenciar-financiamento). Tudo à mão, a partir do boleto e do extrato da Caixa.

## Começar

1. Em **Contas › Nova conta**, crie a conta do financiamento: tipo **Financiamento**, do casal.
2. Em **Patrimônio › Financiamento › Cadastrar contrato**:
   - valor financiado, data do contrato, taxa anual (ex.: 9,5) e prazo total em meses;
   - **primeira parcela acompanhada**: o número da próxima parcela a pagar (ex.: 13) e o vencimento dela;
   - **saldo devedor antes dessa parcela**: está no extrato da Caixa.

Daí em diante, a conta do financiamento mostra o saldo devedor (negativo), que entra no patrimônio.

## Todo mês: a parcela

**Lançar parcela** já vem preenchida com a projeção SAC. Confira com o boleto e ajuste:

- número, vencimento e as partes (amortização, juros, seguros, taxas); o total é a soma;
- **Paga em**: a data em que pagou (vazio = em aberto);
- **Buscar a despesa**: sugere a despesa de mesmo valor até 15 dias do vencimento (a Moradia › Parcela do apartamento, lançada na conta corrente) para ligar ao pagamento.

Só a parcela paga reduz o saldo devedor. Se a despesa ligada for excluída, a parcela volta para em aberto.

## Amortização extra

**Amortização extra**: data, valor, modalidade (reduzir o prazo ou a parcela), a conta corrente de onde sai e, se tiver, o saldo devedor que a Caixa informou depois.

- O app lança a transferência da conta corrente para o financiamento (não é despesa).
- Se o dinheiro estava na caixinha da reserva Amortização do financiamento, faça antes o **resgate** dela ([investimentos](investimentos.md)).
- A tela mostra o saldo calculado no dia e a **diferença** para o informado pela Caixa, para conferir.

## O que a tela mostra

| Bloco | O que é |
|---|---|
| Saldo devedor | inicial − amortizações das parcelas pagas − amortizações extras |
| Amortizado (no app) | o que foi amortizado desde o início do acompanhamento; juros, seguros e taxas pagos |
| Faltam | parcelas que faltam, fim previsto e juros previstos até o fim |
| Projeção SAC | as próximas 12 parcelas: amortização constante, juros sobre o saldo (taxa mensal equivalente), seguros e taxas da última parcela |

A projeção é uma estimativa: o boleto da Caixa é o que vale.
