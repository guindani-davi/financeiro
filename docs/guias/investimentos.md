# Investimentos (caixinhas)

> Regras em [casos de uso, UC-50 a UC-52](../arquitetura/diagramas/casos-de-uso.md#uc-50-registrar-aporte-ou-resgate). Tudo à mão: o app não lê o banco.

## Criar as caixinhas

Uma conta por caixinha, em **Contas › Nova conta**, tipo **Investimento**:

- **Saldo inicial**: o que a caixinha tinha na data do saldo (está no app do banco).
- Ex.: "Caixinha Turbo" (o dinheiro da fatura do mês) e "Caixinha" (reserva de emergência).

Depois, cada caixinha aparece em **Patrimônio › Investimentos**.

Para **renomear**, toque no lápis ao lado do nome, na própria caixinha. O nome muda em todo o app; saldo, retratos e movimentos continuam os mesmos.

## Registrar o saldo (retrato)

Na caixinha, **Registrar saldo**: a data e o valor que o app do banco mostra.

- Um por dia; registrar de novo no mesmo dia substitui.
- O ideal é um no **fim de cada mês**: é ele que mostra quanto a caixinha rendeu.
- O saldo da caixinha é o último retrato mais os aportes e resgates lançados depois dele.

## Aporte e resgate

Na caixinha, **Aporte ou resgate**:

| Tipo | O que informar | O que o app lança |
|---|---|---|
| Aporte | data, conta corrente, valor | sai da conta corrente, entra na caixinha |
| Resgate | data, conta corrente, valor **bruto**, IR e IOF (do comprovante) | sai o bruto da caixinha; chega o **líquido** na conta corrente |
| Ajuste | data, aumenta ou diminui, valor | só corrige o saldo da caixinha |

- Aporte e resgate **não** são despesa nem receita: não entram no orçamento.
- As pontas na conta corrente aparecem em Lançamentos ("Aplicação", "Resgate"), só para leitura.
- A caixinha não aceita transferência comum: aporte e resgate são sempre por aqui.
- Errou? **Excluir** o movimento tira também o lançamento da conta corrente; depois, lance de novo.

## Rendimento

Em **Investimentos** (todas as caixinhas) e na tela de cada caixinha, o **mês a mês** dos últimos 12 meses:

- **Rendimento** = saldo no fim − saldo no início − aportes + resgates brutos.
- Só aparece no mês que tem retrato; sem retrato, "sem dados", e o que rendeu entra no próximo mês com retrato.
- **IR + IOF**: o que foi descontado nos resgates do mês.

Exemplo: começou o mês com R$ 1.000,00, aportou R$ 500,00, resgatou R$ 300,00 (bruto) e o retrato do fim do mês mostra R$ 1.225,00. Rendimento = 1.225 − 1.000 − 500 + 300 = **R$ 25,00**.
